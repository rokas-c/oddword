const { test } = require('node:test');
const assert = require('node:assert/strict');
const Game = require('../lib/game.cjs');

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
    for(let i=0;i<150;i++){
      host('start');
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

test('A translated final guess counts and the reveal shows only the group word',()=>{
  const {game,host,play}=room(3);
  host('start');
  game.words=['Basketball','Soccer'];
  const spy=game.players.find(p=>p.id===game.impostor);
  game.eliminate(spy.id);
  play(spy,'guess',{guess:'krepsinis'});
  assert.equal(game.winner,'Impostor');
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
  assert.throws(()=>play(game.players[0],'clueRounds',{clueRounds:1}));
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
  assert.throws(()=>play(game.players[0],'wordLang',{wordLang:'lt'}));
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
