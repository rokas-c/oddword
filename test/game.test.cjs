const { test } = require('node:test');
const assert = require('node:assert/strict');
const Game = require('../lib/game.cjs');
const groupedPacks=require('../lib/family.json');

function room(n=0) {
  const game = new Game();
  const host = (action, data={})=>game.act(null,true,{action,revision:game.revision,...data});
  const play = (player, action, data={})=>game.act(player.token,false,{action,revision:game.revision,...data});
  for (let i=0;i<n;i++) play({token:'t'+i},'join',{name:'Žaidėjas '+i});
  return {game,host,play};
}

test('Both languages cover every card and theme without revealing other roles',()=>{
  const {game,host}=room(3);
  for(const wordLang of ['en','lt']){
    host('wordLang',{wordLang});
    host('mode',{mode:'Related Word'});
    const pairCount=150+Object.values(groupedPacks).flat().flatMap(group=>group.pairs).length;
    const dealt=new Set();
    for(let i=0;i<pairCount;i++){
      host('start');
      const key=[...game.words].sort().join('|');
      assert.ok(!dealt.has(key));
      dealt.add(key);
      const cards=game.players.map(p=>game.view(p.token,false));
      assert.equal(new Set(cards.map(s=>s.otherWord)).size,2);
      assert.ok(cards.every(s=>s.otherWord && !s.otherWords && !s.otherTheme));
      for(const s of cards) if(s.word==='Basketball') assert.equal(s.otherWord,'Krepšinis');
      game.mode='No Word';
      const spy=game.players.find(p=>p.id===game.impostor);
      game.order=[spy.id,...game.order.filter(id=>id!==spy.id)];
      const card=game.view(spy.token,false);
      assert.ok(card.otherTheme && !card.otherWord && !card.otherWords);
      assert.equal(game.view(null,true).otherWord,undefined);
      game.mode='Related Word';
      host('lobby');
    }
  }
});

for (const [pack,groups] of Object.entries(groupedPacks)) test(pack+' deals every pair once, with matching translations and specific themes',()=>{
  const included=pack==='Characters' ? groups.concat(groupedPacks['Party mix'].filter(g=>g.en==='Cartoon characters')) : groups;
  for (const language of ['en','lt']){
    const {game,host}=room(3);
    host('wordLang',{wordLang:language});
    host('pack',{pack});
    const remaining=new Map();
    for(const group of included) for(const [a,b,c,d] of group.pairs){
      for(const [word,translation] of [[a,b],[c,d]]) {
        assert.ok(word.length<=48 && translation.length<=48);
        assert.ok(!remaining.has(word));
        remaining.set(word,{translation,group});
      }
    }
    const pairCount=pack==='Party mix'?40:30;
    assert.equal(remaining.size,pairCount*2);
    for(let i=0;i<pairCount;i++){
      host('start');
      const spy=game.players.find(p=>p.id===game.impostor);
      game.order=[spy.id,...game.order.filter(id=>id!==spy.id)];
      const card=game.view(spy.token,false);
      game.mode='Related Word';
      for(const player of [spy,game.players.find(p=>p!==spy)]){
        const {word,otherWord}=game.view(player.token,false);
        const [en,lt]=language==='en'?[word,otherWord]:[otherWord,word];
        const entry=remaining.get(en);
        assert.equal(entry.translation,lt);
        assert.equal(card.theme,entry.group[language]);
        remaining.delete(en);
      }
      game.mode='No Word';
      host('lobby');
    }
    assert.equal(remaining.size,0);
  }
});

test('A sleeping phone is flagged only for the host until it reconnects',()=>{
  const {game}=room(3);
  game.players[0].seen=Date.now()-21000;
  assert.ok(game.view(null,true).players[0].away);
  assert.equal(game.view('t1',false).players[0].away,false);
  game.view('t0',false);
  assert.equal(game.view(null,true).players[0].away,false);
});

test('A fresh deck cycle never immediately repeats the previous pair',()=>{
  const {game,host}=room(3);
  host('pack',{pack:'Movies'});
  host('start');
  for(let i=0;i<60;i++){
    const previous=game.lastPair;
    host('redeal');
    assert.notEqual(game.lastPair,previous);
  }
});

test('First human controls the room until leaving or removal, even with bots present',()=>{
  const {game,host,play}=room();
  host('devOn');
  host('addBots',{amount:1});
  for(const name of ['A','B','C']) play({token:name},'join',{name});
  const [,a,b,c]=game.players;
  assert.equal(game.view(a.token,false).controls,true);
  assert.equal(game.view(b.token,false).hostId,a.id);
  assert.equal(game.view(b.token,false).controls,false);
  assert.throws(()=>play(b,'start',{host:true,controls:true}));
  assert.throws(()=>play(a,'remove',{id:a.id}));
  play(a,'clueRounds',{clueRounds:2});
  play(a,'leave');
  assert.equal(game.view(b.token,false).controls,true);
  host('remove',{id:b.id});
  assert.equal(game.view(c.token,false).controls,true);
  play({token:'A'},'join',{name:'A'});
  assert.throws(()=>play(a,'start'));
  play(c,'start');
  assert.equal(game.view(c.token,false).seenCards,undefined);
});

test('Only the host can redeal before the first vote and the previous turn becomes stale',()=>{
  const {game,host,play}=room(3);
  host('pack',{pack:'Party mix'});
  host('clueRounds',{clueRounds:1});
  assert.throws(()=>host('redeal'));
  host('start');
  const before=game.view(null,true);
  const original=game.words.slice().sort();
  play(game.players[0],'peek');
  const spy=game.impostor;
  play(game.players.find(p=>p.id===before.speaker),'done');
  assert.throws(()=>play(game.players[1],'redeal'));
  play(game.players[0],'redeal');
  const after=game.view(null,true);
  assert.equal(game.impostor,spy);
  assert.deepEqual(after.order,before.order);
  assert.equal(after.speaker,before.speaker);
  assert.equal(after.deal,before.deal+1);
  assert.notDeepEqual(game.words.slice().sort(),original);
  assert.deepEqual(after.seenCards,[]);
  assert.equal(after.pack,'Party mix');
  assert.throws(()=>play(game.players.find(p=>p.id===after.speaker),'done',{revision:before.revision}));
  for(const id of after.order) play(game.players.find(p=>p.id===id),'done');
  assert.throws(()=>host('redeal'));
  for(let i=0;i<3;i++) play(game.players[i],'vote',{id:game.players[(i+1)%3].id});
  host('next');
  assert.throws(()=>host('redeal'));
  host('lobby');
  assert.deepEqual(game.score,{Group:0,Impostor:0});
});

test('Wins count once, survive rematches and stay separate from bot tests',()=>{
  const {game,host,play}=room(3);
  host('start');
  game.eliminate(game.impostor);
  assert.deepEqual(game.score,{Group:0,Impostor:0});
  host('skip');
  assert.throws(()=>host('skip'));
  assert.deepEqual(game.view(null,true).score,{Group:1,Impostor:0});
  host('start');
  assert.throws(()=>host('resetScore'));
  game.eliminate(game.players.find(p=>p.id!==game.impostor).id);
  assert.deepEqual(game.view('t0',false).score,{Group:1,Impostor:1});
  host('lobby');
  host('devOn');
  assert.deepEqual(game.score,{Group:0,Impostor:0});
  host('mode',{mode:'Related Word'});
  host('start');
  game.eliminate(game.impostor);
  assert.deepEqual(game.score,{Group:1,Impostor:0});
  host('devOff');
  assert.deepEqual(game.score,{Group:1,Impostor:1});
  assert.throws(()=>play(game.players[1],'resetScore'));
  host('resetScore');
  assert.deepEqual(game.score,{Group:0,Impostor:0});
  assert.equal(game.players.length,3);
});

test('A translated final guess counts and the reveal shows only the group word',()=>{
  const {game,host,play}=room(3);
  host('start');
  game.words=['Basketball','Soccer'];
  const spy=game.players.find(p=>p.id===game.impostor);
  game.eliminate(spy.id);
  play(spy,'guess',{guess:'krepsinis'});
  assert.equal(game.winner,'Impostor');
  assert.deepEqual(game.score,{Group:0,Impostor:1});
  assert.deepEqual(game.view(null,true).otherWords,['Krepšinis']);
});

test('Starting requires at least three players, including in dev mode',()=>{
  for (const n of [0,1,2]) {
    const {game,host}=room(n);
    assert.throws(()=>host('start'),/three players/);
    host('devOn');
    assert.throws(()=>host('start'),/three players/);
    assert.equal(game.phase,'lobby');
    host('addBots',{amount:3-n});
    host('start');
    assert.equal(game.phase,'clues');
  }
});

test('Only the host can choose 1–10 rounds, and only before dealing',()=>{
  const {game,host,play}=room(4);
  assert.equal(game.view(null,true).clueRounds,3);
  assert.throws(()=>play(game.players[1],'clueRounds',{clueRounds:1}));
  for(const clueRounds of [0,-1,11,1.2,'2',null]) assert.throws(()=>host('clueRounds',{clueRounds}));
  for(let clueRounds=1;clueRounds<=10;clueRounds++){
    host('clueRounds',{clueRounds});
    assert.equal(game.view(game.players[0].token,false).clueRounds,clueRounds);
    host('start');
    assert.throws(()=>host('clueRounds',{clueRounds:2}));
    for (const n of [4,3]) {
      for(let i=0;i<clueRounds*n;i++){
        const view=game.view(null,true);
        assert.equal(view.phase,'clues');
        assert.equal(view.clueRound,1+Math.floor(i/n));
        play(game.active.find(p=>p.id===view.speaker),'done');
      }
      assert.equal(game.phase,'vote');
      const target=game.active.find(p=>p.id!==game.impostor);
      play(game.active.find(p=>p!==target),'vote',{id:target.id});
      host('close');
      if(n===4) host('next');
    }
    host('start');
    assert.equal(game.view(null,true).clueRounds,clueRounds);
    host('lobby');
  }
});

test('Dev controls require the host, a lobby and an explicit opt-in',()=>{
  const {game,host,play}=room(3);
  const human=game.players[0];
  assert.throws(()=>host('addBots',{amount:1}));
  assert.throws(()=>play(human,'devOn'));
  host('devOn');
  assert.equal(game.view(human.token,false).dev,undefined);
  for (const action of ['addBots','devOff','clearBots','stepBot','pauseBots']) {
    assert.throws(()=>play(human,action,{amount:1}));
  }
  for(const amount of [0,-1,'1',1.2,14]) assert.throws(()=>host('addBots',{amount}));
  host('addBots',{amount:13});
  assert.equal(game.players.length,16);
  assert.equal(new Set(game.players.map(p=>p.name)).size,16);
  assert.throws(()=>host('addBots',{amount:1}));
  host('clearBots');
  assert.equal(game.players.length,3);
  host('addBots',{amount:1});
  host('start');
  assert.throws(()=>host('clearBots'));
  assert.throws(()=>host('addBots',{amount:1}));
  host('devOff');
  assert.equal(game.phase,'lobby');
  assert.equal(game.players.length,3);
  assert.equal(game.players[0],human);
  assert.ok(!game.pendingBot());
});

test('Bots finish three rounds and legal voting without exposing secrets',()=>{
  for(const n of [3,16]){
    const {game,host}=room();
    host('devOn');
    host('addBots',{amount:n});
    host('pauseBots');
    host('start');
    for(let i=0;i<3*n;i++){
      const board=game.view(null,true);
      assert.equal(board.word,undefined);
      assert.equal(board.impostor,undefined);
      assert.equal(board.clueRound,1+Math.floor(i/n));
      assert.equal(board.seenCards.length,n);
      assert.equal(board.speaker,board.order[i%n]);
      assert.equal(game.pendingBot().id,board.speaker);
      host('stepBot');
    }
    assert.equal(game.phase,'vote');
    for(let i=0;i<n;i++){
      const bot=game.pendingBot();
      host('stepBot');
      assert.notEqual(game.votes.get(bot.id),bot.id);
    }
    assert.equal(game.tally.reduce((s,t)=>s+t.count,0),n);
  }
});

test('Human turns cannot be skipped by bots, including after a reload',()=>{
  const {game,host,play}=room(1);
  host('devOn');
  host('addBots',{amount:2});
  host('pauseBots');
  host('start');
  while(game.pendingBot()) host('stepBot');
  const person=game.players[0];
  const before=game.view(person.token,false);
  assert.equal(before.me,before.speaker);
  assert.throws(()=>host('stepBot'));
  play(person,'done');
  assert.throws(()=>play(person,'done',{revision:before.revision}));
  assert.ok(game.pendingBot());
  host('devOff');
  assert.throws(()=>host('stepBot'));
});

test('Tied bots can only vote for eligible runoff candidates',()=>{
  const {game,host,play}=room();
  host('devOn');
  host('addBots',{amount:4});
  host('start');
  host('pauseBots');
  while(game.phase==='clues') host('stepBot');
  const [a,b,c,d]=game.players;
  for (const [voter,target] of [[a,b],[b,a],[c,b],[d,a]]) play(voter,'vote',{id:target.id});
  host('open');
  for(let i=0;i<4;i++) host('stepBot');
  assert.equal(game.tally.filter(x=>x.count).length,2);
  assert.ok(game.tally.filter(x=>x.count).every(x=>[a.id,b.id].includes(x.id)));
});

test('No Word protects roles and accepts Lithuanian guesses without accents',()=>{
  const {game,host,play}=room(3);
  host('wordLang',{wordLang:'lt'});
  host('start');
  const spy=game.players.find(p=>p.id===game.impostor);
  const group=game.players.filter(p=>p!==spy);
  const card=game.view(spy.token,false);
  assert.equal(card.word,undefined);
  assert.equal(card.bluff,true);
  assert.equal(!!card.theme,game.order[0]===spy.id);
  for(const p of group) assert.equal(game.view(p.token,false).word,game.words[0]);
  assert.throws(()=>host('open'));
  for(let i=0;i<9;i++) play(game.players.find(p=>p.id===game.order[i%3]),'done');
  play(spy,'vote',{id:group[0].id});
  for(const p of group) play(p,'vote',{id:spy.id});
  assert.equal(game.phase,'guess');
  assert.throws(()=>play(group[0],'guess',{guess:'žąsis'}));
  game.words=['Žąsis','Antis'];
  play(spy,'guess',{guess:'ZASIS'});
  assert.equal(game.winner,'Impostor');
  assert.throws(()=>play(spy,'guess',{guess:'antis'}));
});

test('English is the default and only the host can choose the shared deck before dealing',()=>{
  const {game,host,play}=room(3);
  assert.equal(game.view(null,true).wordLang,'en');
  assert.throws(()=>play(game.players[1],'wordLang',{wordLang:'lt'}));
  assert.throws(()=>host('wordLang',{wordLang:'xx'}));
  const labels=game.view(null,true).packs.slice(1);
  for (const [language,deck] of [['en',require('../lib/words.en.json')],['lt',require('../lib/words.json')]]) {
    host('wordLang',{wordLang:language});
    host('mode',{mode:'Related Word'});
    assert.equal(Object.values(deck).flat().length,150);
    for (const [index,pairs] of Object.values(deck).entries()) {
      host('pack',{pack:labels[index]});
      host('start');
      assert.throws(()=>host('wordLang',{wordLang:language==='en'?'lt':'en'}));
      const cards=game.players.map(p=>game.view(p.token,false));
      assert.ok(cards.every(s=>s.wordLang===language));
      const words=new Set(cards.map(s=>s.word));
      assert.equal(words.size,2);
      assert.ok(pairs.some(pair=>pair.every(word=>words.has(word))));
      host('lobby');
    }
  }
});
