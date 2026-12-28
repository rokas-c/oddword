const { test } = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const Game = require('../lib/game.cjs');
const groupedPacks=require('../lib/family.json');

function room(n=0) {
  const game = new Game();
  const host = (action, data={})=>game.act(null,true,{action,revision:game.revision,...data});
  const play = (player, action, data={})=>game.act(player.token,false,{action,revision:game.revision,...data});
  for (let i=0;i<n;i++) play({token:'t'+i},'join',{name:'Žaidėjas '+i});
  return {game,host,play};
}

function confirmAll(game) {
  for (const p of game.players) if (!p.bot) game.act(p.token,false,{action:'accept',revision:game.revision});
  assert.equal(game.phase,'clues');
}

test('Both languages cover every pair without revealing a category or alternate word',()=>{
  const {game,host}=room(3);
  for(const wordLang of ['en','lt']){
    host('wordLang',{wordLang});
    const pairCount=150+Object.values(groupedPacks).flat().flatMap(group=>group.pairs).length;
    const dealt=new Set();
    for(let i=0;i<pairCount;i++){
      host('start');
      assert.ok(!dealt.has(game.lastPair));
      dealt.add(game.lastPair);
      const spy=game.players.find(p=>p.id===game.impostor);
      game.order=[spy.id,...game.order.filter(id=>id!==spy.id)];
      const card=game.view(spy.token,false);
      assert.equal(card.bluff,true);
      for(const viewer of [card,game.view(null,true),game.view(null,false)]) {
        for(const key of ['word','otherWord','words','otherWords','theme','otherTheme','pack','packs']) assert.ok(!(key in viewer));
      }
      const regular=game.players.find(p=>p!==spy);
      for(const word of game.lastPair){
        game.words=[word];
        const view=game.view(regular.token,false);
        assert.equal(view.word,word);
        assert.ok(view.otherWord && !view.otherWords);
        if(word==='Basketball') assert.equal(view.otherWord,'Krepšinis');
      }
      host('lobby');
    }
  }
});

for (const [pack,groups] of Object.entries(groupedPacks)) test(pack+' deals every pair once with matching translations',()=>{
  const included=pack==='Characters' ? groups.concat(groupedPacks['Party mix'].filter(g=>g.en==='Cartoon characters')) : groups;
  for (const language of ['en','lt']){
    const {game,host}=room(3);
    host('wordLang',{wordLang:language});
    host('pack',{pack});
    const pairs=included.flatMap(g=>g.pairs);
    const remaining=new Map(pairs.flatMap(([a,b,c,d])=>[[a,b],[c,d]]));
    assert.equal(remaining.size,pairs.length*2);
    for(const _ of pairs){
      host('start');
      for(const word of game.lastPair){
        game.words=[word];
        const player=game.players.find(p=>p.id!==game.impostor);
        const {otherWord}=game.view(player.token,false);
        const [en,lt]=language==='en'?[word,otherWord]:[otherWord,word];
        assert.ok(en.length<=48 && lt.length<=48);
        assert.equal(remaining.get(en),lt);
        remaining.delete(en);
      }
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
    confirmAll(game);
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
  confirmAll(game);
  const before=game.view(null,true);
  const original=game.words.slice().sort();
  const spy=game.impostor;
  play(game.players.find(p=>p.id===before.speaker),'done');
  assert.throws(()=>play(game.players[1],'redeal'));
  play(game.players[0],'redeal');
  assert.equal(game.phase,'confirm');
  confirmAll(game);
  const after=game.view(null,true);
  assert.equal(game.impostor,spy);
  assert.deepEqual(after.order,before.order);
  assert.equal(after.speaker,before.speaker);
  assert.equal(after.deal,before.deal+1);
  assert.notDeepEqual(game.words.slice().sort(),original);
  assert.equal(after.seenCards,undefined);
  assert.equal(game.pack,'Party mix');
  assert.throws(()=>play(game.players.find(p=>p.id===after.speaker),'done',{revision:before.revision}));
  for(const id of after.order) play(game.players.find(p=>p.id===id),'done');
  assert.throws(()=>host('redeal'));
  for(let i=0;i<3;i++) play(game.players[i],'vote',{id:game.players[(i+1)%3].id});
  assert.throws(()=>host('next'));
  host('open');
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
  host('mode',{mode:'No final guess'});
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
    confirmAll(game);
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
    confirmAll(game);
    for (const n of [4,3]) {
      const rounds=n===4?clueRounds:1;
      assert.equal(game.view(null,true).clueRounds,rounds);
      for(let i=0;i<rounds*n;i++){
        const view=game.view(null,true);
        assert.equal(view.phase,'clues');
        assert.equal(view.clueRound,1+Math.floor(i/n));
        play(game.active.find(p=>p.id===view.speaker),'done');
      }
      assert.equal(game.phase,'vote');
      const target=game.active.find(p=>p.id!==game.impostor);
      play(game.active.find(p=>p!==target),'vote',{id:target.id});
      host('close');
      if(n===4) {
        assert.equal(game.view(target.token,false).clueRounds,1);
        host('next');
      }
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
      assert.equal(board.seenCards,undefined);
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
  confirmAll(game);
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

test('Only bots outside the tie vote, and only for eligible runoff candidates',()=>{
  const {game,host,play}=room();
  host('devOn');
  host('addBots',{amount:4});
  host('start');
  host('pauseBots');
  while(game.phase==='clues') host('stepBot');
  const [a,b,c,d]=game.players;
  for (const [voter,target] of [[a,b],[b,a],[c,b],[d,a]]) play(voter,'vote',{id:target.id});
  host('open');
  for (const voter of [c,d]) {
    assert.equal(game.pendingBot(),voter);
    host('stepBot');
  }
  // An eliminated impostor bot may already be waiting to make its final guess.
  assert.notEqual(game.phase,'vote');
  assert.equal(game.tally.reduce((sum,x)=>sum+x.count,0),2);
  assert.ok(game.tally.every(x=>[a.id,b.id].includes(x.id)));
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
  assert.equal(card.theme,undefined);
  confirmAll(game);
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
    host('mode',{mode:'No final guess'});
    assert.equal(Object.values(deck).flat().length,150);
    for (const [index,pairs] of Object.values(deck).entries()) {
      host('pack',{pack:labels[index]});
      host('start');
      assert.throws(()=>host('wordLang',{wordLang:language==='en'?'lt':'en'}));
      const cards=game.players.map(p=>game.view(p.token,false));
      assert.ok(cards.every(s=>s.wordLang===language));
      const words=new Set(cards.filter(s=>!s.bluff).map(s=>s.word));
      assert.equal(words.size,1);
      assert.ok(pairs.some(pair=>pair.some(word=>words.has(word))));
      host('lobby');
    }
  }
});

test('Confirmations stay private, cannot be forged, and reset on rejection',()=>{
  const {game,host,play}=room(4);
  assert.throws(()=>host('mode',{mode:'Related Word'}));
  host('start');
  const spy=game.players.find(p=>p.id===game.impostor);
  const [a,b,c]=game.players.filter(p=>p!==spy);
  const before=game.view(null,true);
  const observer=game.view(c.token,false);
  const revision=game.revision;
  const word=game.words[0];
  assert.throws(()=>host('accept'));
  assert.throws(()=>play(game.players[1],'reject'));
  assert.throws(()=>play({token:'stranger'},'accept'));
  assert.throws(()=>host('skipSpeaker'));
  assert.throws(()=>host('redeal'));
  play(a,'accept');
  assert.throws(()=>play(game.players[2],'reject'));
  assert.throws(()=>play(a,'accept'));
  assert.equal(game.view(a.token,false).confirmed,true);
  assert.deepEqual(game.view(null,true),before);
  assert.deepEqual(game.view(c.token,false),observer);
  host('reject');
  assert.notEqual(game.words[0],word);
  assert.equal(game.impostor,spy.id);
  assert.equal(game.view(a.token,false).confirmed,false);
  assert.throws(()=>play(c,'reject',{revision}));
  assert.throws(()=>play(c,'accept',{revision}));
  for(const p of [a,b,c]) play(p,'accept');
  assert.equal(game.phase,'confirm');
  assert.equal(game.view(null,true).speaker,undefined);
  play(spy,'accept');
  assert.equal(game.phase,'clues');
  assert.throws(()=>play(b,'reject'));
});

for (const language of ['en','lt']) test('Characters and Movies have distinct cards and exhaust cleanly in '+language,()=>{
  const {game,host,play}=room(3);
  host('wordLang',{wordLang:language});
  const all=new Set();
  for (const pack of ['Characters','Movies']) {
    host('pack',{pack});
    host('start');
    const regular=game.players.find(p=>p.id!==game.impostor);
    const groups=groupedPacks[pack].slice();
    if (pack==='Characters') groups.push(groupedPacks['Party mix'].find(g=>g.en==='Cartoon characters'));
    const expected=groups.flatMap(g=>g.pairs.flatMap(([a,b,c,d])=>language==='en'?[a,c]:[b,d]));
    const remaining=new Set(expected);
    assert.equal(remaining.size,expected.length);
    while(game.phase==='confirm'){
      const {word}=game.view(regular.token,false);
      assert.ok(remaining.delete(word), 'Unexpected or repeated card: '+word);
      const key=word.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
      assert.ok(key && !all.has(key), 'Duplicate card: '+word);
      all.add(key);
      host('reject');
    }
    assert.equal(remaining.size,0);
    assert.equal(game.phase,'lobby');
    assert.equal(game.view(null,true).exhausted,true);
    host('start');
    confirmAll(game);
    host('lobby');
  }
});

test('Only hosts skip live turns, including the last speaker, once per revision',()=>{
  const {game,host,play}=room(3);
  host('clueRounds',{clueRounds:1});
  host('start');
  confirmAll(game);
  const revision=game.revision;
  assert.throws(()=>play(game.players[1],'skipSpeaker',{controls:true}));
  host('skipSpeaker');
  assert.throws(()=>host('skipSpeaker',{revision}));
  assert.equal(game.speakerIndex,1);
  play(game.players[0],'skipSpeaker');
  host('skipSpeaker');
  assert.equal(game.phase,'vote');
  assert.throws(()=>host('skipSpeaker'));
});

for (const [initial,remaining] of [[2,2],[3,3],[3,2]]) test('Only remaining leaders give clues after a tied revote ('+initial+' to '+remaining+')',()=>{
  const {game,host,play}=room(6);
  host('start');
  confirmAll(game);
  const [a,b,c,d,e,f]=game.players;
  game.impostor=f.id;
  const order=game.order.slice();
  const deal=game.deal;
  for(let i=0;i<18;i++) host('skipSpeaker');
  const firstVote=game.revision;
  const targets=initial===3?[b,c,a,a,b,c]:[b,a,a,b,a,b];
  targets.forEach((p,i)=>play(game.players[i],'vote',{id:p.id}));
  assert.equal(game.phase,'result');
  assert.equal(game.view(null,true).tieClues,false);
  assert.equal(game.tied.length,initial);
  assert.throws(()=>host('next'));
  assert.throws(()=>play(b,'open'));
  play(a,'open');
  assert.equal(game.phase,'vote');
  assert.equal(game.votes.size,0);
  assert.equal(game.tally,null);
  assert.throws(()=>play(f,'vote',{id:b.id,revision:firstVote}));
  assert.throws(()=>play(f,'vote',{id:e.id}));

  // A repeated tie never eliminates someone at random.
  for(let round=0;round<2;round++){
    const excluded=round===0?initial:remaining;
    const voters=game.players.slice(excluded);
    assert.deepEqual(game.view(null,true).voters,voters.map(p=>p.id));
    for (const p of game.players.slice(0,excluded)) {
      assert.throws(()=>play(p,'vote',{id:p===a?b.id:a.id}));
    }
    const votes=remaining===3?[a,b,c]:voters.length===4?[a,b,a,b]:[a,b];
    votes.forEach((p,i)=>play(voters[i],'vote',{id:p.id}));
    if (votes.length<voters.length) host('close');
    const candidates=game.players.slice(0,remaining).map(p=>p.id);
    assert.deepEqual(game.tied,candidates);
    assert.equal(game.view(a.token,false).tieClues,true);
    assert.deepEqual(game.out,[]);
    host('open');
    assert.deepEqual(game.order,order.filter(id=>candidates.includes(id)));
    assert.throws(()=>host('redeal'));
    assert.throws(()=>play(d,'done'));
    assert.throws(()=>play(a,'vote',{id:b.id}));
    for(const id of game.order){
      const board=game.view(null,true);
      assert.equal(board.clueRounds,1);
      assert.equal(board.speaker,id);
      assert.equal(board.deal,deal);
      play(game.players.find(p=>p.id===id),'done');
    }
    assert.equal(game.phase,'vote');
    assert.throws(()=>play(f,'vote',{id:game.players[remaining].id}));
  }
  for (const voter of game.players.slice(remaining)) play(voter,'vote',{id:a.id});
  assert.deepEqual(game.out,[a.id]);
  assert.equal(game.tally.length,remaining);
  assert.throws(()=>host('open'));
  host('next');
  assert.equal(game.view(null,true).clueRounds,1);
  assert.equal(game.order.length,5);
  assert.ok(!game.order.includes(a.id));
  assert.deepEqual(game.tied,[]);
});

test('A decisive revote eliminates the leader without extra clues',()=>{
  const {game,host,play}=room(4);
  host('clueRounds',{clueRounds:1});
  host('start');
  confirmAll(game);
  const [a,b,c,d]=game.players;
  for(let i=0;i<4;i++) host('skipSpeaker');
  for(const [p,target] of [[a,b],[b,a],[c,a],[d,b]]) play(p,'vote',{id:target.id});
  host('open');
  assert.equal(game.phase,'vote');
  play(c,'vote',{id:a.id});
  const waiting=game.view(a.token,false);
  assert.deepEqual(waiting.voters,[c.id,d.id]);
  assert.deepEqual(waiting.players.filter(p=>p.voted).map(p=>p.id),[c.id]);
  assert.ok(game.view(d.token,false).players.every(p=>!p.voted));
  assert.throws(()=>play(b,'vote',{id:a.id}));
  play(d,'vote',{id:a.id});
  assert.deepEqual(game.out,[a.id]);
  assert.throws(()=>host('open'));
});

test('An early close and a tied revote restrict bot clues to the leaders',()=>{
  const {game,host,play}=room();
  host('devOn');
  host('addBots',{amount:5});
  host('pauseBots');
  host('start');
  while(game.phase==='clues') host('stepBot');
  const [a,b,c,d]=game.players;
  for(let i=0;i<2;i++){
    play(c,'vote',{id:a.id});
    play(d,'vote',{id:b.id});
    host('close');
    host('open');
  }
  assert.equal(game.phase,'clues');
  const speakers=[];
  for(let i=0;i<2;i++){
    speakers.push(game.pendingBot().id);
    host('stepBot');
  }
  assert.deepEqual(new Set(speakers),new Set([a.id,b.id]));
  assert.equal(game.phase,'vote');
  for(let i=0;i<3;i++) host('stepBot');
  assert.deepEqual(game.tally.map(x=>x.id).sort(),[a.id,b.id].sort());
  assert.equal(game.out.length,1);
});

test('A full tie leads to one extra clue each and a fresh vote, even after an elimination',()=>{
  const {game,host,play}=room(4);
  host('start');
  confirmAll(game);
  const [a,b,c,d]=game.players;
  game.impostor=c.id;
  while(game.phase==='clues') host('skipSpeaker');
  play(a,'vote',{id:d.id});
  host('close');
  host('next');
  while(game.phase==='clues') host('skipSpeaker');
  for (const [voter,target] of [[a,b],[b,c],[c,a]]) play(voter,'vote',{id:target.id});
  assert.equal(game.view(null,true).tieClues,true);
  host('open');
  assert.equal(game.phase,'clues');
  assert.equal(game.view(null,true).clueRounds,1);
  for(let i=0;i<3;i++) host('skipSpeaker');
  assert.equal(game.phase,'vote');
  assert.deepEqual(game.tied,[]);
  assert.deepEqual(game.view(null,true).voters,[a.id,b.id,c.id]);
  assert.throws(()=>play(d,'vote',{id:b.id}));
  play(a,'vote',{id:b.id});
  play(b,'vote',{id:a.id});
  host('close');
  assert.equal(game.view(null,true).tieClues,false);
  host('open');
  assert.deepEqual(game.view(null,true).voters,[c.id]);
  assert.throws(()=>play(d,'vote',{id:b.id}));
  play(c,'vote',{id:a.id});
  assert.deepEqual(game.out,[d.id,a.id]);
});

test('A phone host who is the impostor never gets a category or secret during play',()=>{
  const {game,host,play}=room(3);
  host('pack',{pack:'Characters'});
  host('start');
  const [a,b,c]=game.players;
  game.impostor=a.id;
  const checkCard=()=>{
    const card=game.view(a.token,false);
    assert.ok(card.controls);
    for(const key of ['word','otherWord','words','otherWords','theme','otherTheme','pack','packs']) assert.ok(!(key in card));
  };
  checkCard();
  play(a,'reject');
  checkCard();
  confirmAll(game);
  checkCard();
  for(let i=0;i<9;i++) play(a,'skipSpeaker');
  checkCard();
  for(const [p,target] of [[a,b],[b,a],[c,a]]) play(p,'vote',{id:target.id});
  assert.equal(game.phase,'guess');
  checkCard();
  assert.throws(()=>play(c,'guess',{guess:game.words[0]}));
});

test('Avatar assignment uses available slots and changes only the authenticated player',()=>{
  const {game,play,host}=room(16);
  const [a,b]=game.players;
  assert.equal(new Set(game.players.map(p=>p.slot)).size,16);
  const previous=b.slot;
  const slot=(a.slot+1)%16;
  const revision=game.revision;
  play(a,'avatar',{avatar:slot,id:b.id});
  assert.equal(a.slot,slot);
  assert.equal(b.slot,previous);
  assert.equal(game.revision,revision);
  for(const viewer of [game.view(null,true),game.view(b.token,false)]) assert.equal(viewer.players[0].slot,slot);
  assert.throws(()=>host('avatar',{avatar:2}));
  assert.throws(()=>play({token:'guest'},'avatar',{avatar:2}));
  host('start');
  const deal=game.deal;
  play(a,'accept');
  play(a,'avatar',{avatar:6});
  assert.equal(game.view(a.token,false).confirmed,true);
  assert.equal(game.deal,deal);
  host('lobby');
  assert.equal(game.players[0].slot,6);
  play(a,'leave');
  play(a,'join',{name:a.name,avatar:6});
  assert.equal(game.players.at(-1).slot,6);
});

test('Invalid avatars never overwrite a profile or create a player',()=>{
  const {game,play}=room(1);
  const [a]=game.players;
  const before=game.view(null,true);
  for(const avatar of [-1,16,2.4,null,{},[],true,'<svg/>','/9j/','A'.repeat(32772),Buffer.alloc(500).toString('base64')]){
    assert.throws(()=>play(a,'avatar',{avatar}),/Invalid avatar/);
    assert.throws(()=>play({token:'other'},'join',{name:'Guest',avatar}),/Invalid avatar/);
    assert.deepEqual(game.view(null,true),before);
  }
});

// 160×160 canvas.toDataURL('image/jpeg', 0.8) from each browser engine.
for (const engine of ['webkit','chromium']) test(engine+' photo can be saved, reused on join and replaced',()=>{
  const photo=readFileSync(__dirname+'/fixtures/'+engine+'-solid.jpg');
  const avatar=photo.toString('base64');
  const {game,play}=room(2);
  const [a,b]=game.players;
  play(a,'avatar',{avatar});
  const {photoId,photo:stored}=a;
  assert.ok(photoId);
  assert.equal(game.view(b.token,false).players[0].photoId,photoId);
  assert.ok(!stored.includes('JFIF') && !stored.includes('Exif') && !stored.includes('ICC_PROFILE'));
  // Keep the frame, tables, restart interval (if present) and compressed scan intact.
  const firstTableOrFrame=Buffer.from([0xff,engine==='webkit'?0xc0:0xdb]);
  assert.deepEqual(stored.subarray(2),photo.subarray(photo.indexOf(firstTableOrFrame)));
  play(a,'leave');
  play(a,'join',{name:a.name,avatar});
  const rejoined=game.players.at(-1);
  assert.deepEqual(rejoined.photo,stored);
  play(a,'avatar',{avatar:4});
  assert.equal(rejoined.slot,4);
  assert.equal(rejoined.photoId,undefined);
  assert.equal(rejoined.photo,undefined);
});

test('Reject malformed JPEG restart intervals and unexpected scan markers',()=>{
  const original=readFileSync(__dirname+'/fixtures/webkit-solid.jpg');
  const interval=original.indexOf(Buffer.from([0xff,0xdd]));
  const first=original.indexOf(Buffer.from([0xff,0xd0]));
  assert.ok(interval>0 && first>interval);
  const {game,play}=room(1);
  for (const [offset,value] of [[interval+3,3],[interval+5,0],[first+1,0xd1],[first+1,0xda]]) {
    const photo=Buffer.from(original);
    photo[offset]=value;
    assert.throws(()=>play(game.players[0],'avatar',{avatar:photo.toString('base64')}),/Invalid avatar/);
  }
});

test('Balanced roles use private history, preserve a chance of repeats and ignore redeals',()=>{
  const {game,host,play}=room(6);
  assert.equal(game.view(null,true).balanced,true);
  assert.throws(()=>play(game.players[1],'balanced',{balanced:false}));
  assert.throws(()=>host('balanced',{balanced:'yes'}));
  host('start');
  const previous=game.players.find(p=>p.id===game.impostor);
  const others=game.players.filter(p=>p!==previous);
  assert.ok(game.roleWeight(previous)>0 && game.roleWeight(previous)<game.roleWeight(others[0]));
  const history=game.players.map(p=>p.history);
  assert.ok(!JSON.stringify(game.view(null,true)).includes('history'));
  confirmAll(game);
  host('redeal');
  assert.deepEqual(game.players.map(p=>p.history),history);
  assert.throws(()=>host('balanced',{balanced:false}));
  host('lobby');
  host('devOn');
  host('start');
  host('devOff');
  assert.deepEqual(game.players.map(p=>p.history),history);
  play(game.players[0],'balanced',{balanced:false});
  assert.ok(game.players.every(p=>game.roleWeight(p)===100));
});

test('Double Impostor requires five players and protects both identities through a redeal',()=>{
  const {game,host,play}=room(4);
  const [phone,other]=game.players;
  assert.throws(()=>play(other,'mode',{mode:'Double Impostor'}));
  play(phone,'mode',{mode:'Double Impostor'});
  assert.equal(game.view(null,true).minimum,5);
  assert.throws(()=>host('start'),/five players/);
  play({token:'extra'},'join',{name:'Extra'});
  for(const teamKnown of [true,false]){
    play(phone,'teamKnown',{teamKnown});
    host('start');
    const team=game.impostors;
    assert.equal(new Set(team).size,2);
    const board=game.view(null,true);
    for(const key of ['impostors','partner','impostor','bluff','teammate','word']) assert.ok(!(key in board));
    for(const p of game.players){
      const card=game.view(p.token,false);
      assert.equal(card.teammate,teamKnown && team.includes(p.id)?team.find(id=>id!==p.id):undefined);
      assert.equal(!!card.bluff,team.includes(p.id));
      assert.equal(card.word,team.includes(p.id)?undefined:game.words[0]);
      assert.equal(card.impostors,undefined);
      if (!card.controls) assert.throws(()=>play(p,'reject'));
    }
    confirmAll(game);
    host('redeal');
    assert.deepEqual(game.impostors,team);
    host('lobby');
  }
});

test('Double Impostor reveals only an eliminated player and ends on capture or parity',()=>{
  for(const outcome of ['capture','parity','last pair']){
    const {game,host,play}=room(5);
    host('mode',{mode:'Double Impostor'});
    host('start');
    confirmAll(game);
    const spies=game.players.filter(p=>game.impostors.includes(p.id));
    const group=game.players.filter(p=>!spies.includes(p));
    const voteOut=target=>{
      while(game.phase==='clues')host('skipSpeaker');
      play(game.active.find(p=>p!==target),'vote',{id:target.id});
      host('close');
    };
    if(outcome==='parity') voteOut(group[0]);
    else {
      voteOut(spies[0]);
      const board=game.view(null,true);
      assert.equal(board.phase,'result');
      assert.deepEqual(board.caught,[spies[0].id]);
      assert.equal(board.impostors,undefined);
      assert.equal(board.eliminated.impostor,true);
      assert.equal(board.clueRounds,3);
      host('next');
      if(outcome==='capture') voteOut(spies[1]);
      else {
        voteOut(group[0]);
        host('next');
        voteOut(group[1]);
      }
    }
    const final=game.view(null,true);
    assert.equal(final.phase,'end');
    assert.equal(final.winner,outcome==='capture'?'Group':'Impostor');
    assert.deepEqual(final.impostors,game.impostors);
    assert.equal(final.score[final.winner],1);
  }
});

test('Undercover gives identical card controls and only one word per player in both languages',()=>{
  for(const wordLang of ['en','lt']){
    const {game,host,play}=room(5);
    host('wordLang',{wordLang});
    host('mode',{mode:'Undercover'});
    host('start');
    const spy=game.players.find(p=>p.id===game.impostor);
    const first=game.words.slice();
    host('reject');
    assert.equal(game.impostor,spy.id);
    assert.ok(game.words.every(word=>!first.includes(word)));
    assert.equal(new Set(game.words).size,2);
    for(const p of game.players){
      const card=game.view(p.token,false);
      assert.equal(card.word,game.words[p===spy?1:0]);
      assert.ok(card.otherWord);
      for(const field of ['impostor','bluff','teammate','words','otherWords']) assert.ok(!(field in card));
    }
    confirmAll(game);
    assert.equal(game.view(spy.token,false).word,game.words[1]);
    assert.equal(game.view(null,true).words,undefined);
    game.eliminate(spy.id);
    const end=game.view(null,true);
    assert.equal(end.winner,'Group');
    assert.deepEqual(end.words,game.words);
    assert.equal(end.otherWords.length,2);
  }
});

test('Chaos shares one twist per clue round, including extra clues, without changing cards',()=>{
  const {game,host,play}=room(4);
  host('mode',{mode:'Chaos'});
  host('start');
  confirmAll(game);
  const [a,b,c,d]=game.players;
  const deal=game.deal;
  let previous;
  for(let n=0;n<3;n++){
    const twist=game.view(null,true).twist;
    assert.ok(twist && twist!==previous);
    for(const p of game.players){
      assert.equal(game.view(p.token,false).twist,twist);
      host('skipSpeaker');
    }
    previous=twist;
  }
  assert.equal(game.view(null,true).twist,undefined);
  for(const [p,target] of [[a,b],[b,a],[c,b],[d,a]]) play(p,'vote',{id:target.id});
  host('open');
  play(c,'vote',{id:a.id});
  play(d,'vote',{id:b.id});
  host('open');
  assert.notEqual(game.view(null,true).twist,previous);
  assert.equal(game.order.length,2);
  assert.equal(game.deal,deal);
});

test('Multiple word packs form a deduplicated deck and reject invalid selections',()=>{
  const {game,host,play}=room(3);
  const [phone,guest]=game.players;
  for (const pack of [[],['Food','Food'],['Mixed bag','Food'],['Things',5],['toString'],['Bad']])
    assert.throws(()=>host('pack',{pack}));
  const pack=['Characters','Party mix'];
  assert.throws(()=>play(guest,'pack',{pack}));
  play(phone,'pack',{pack});
  assert.deepEqual(game.view(null,true).selectedPacks,pack);
  const allowed=new Set(pack.flatMap(k=>groupedPacks[k].flatMap(g=>g.pairs.map(row=>row[0]))));
  while(allowed.size){
    host('start');
    assert.ok(allowed.delete(game.lastPair[0]));
    assert.equal(game.view(phone.token,false).selectedPacks,undefined);
    host('lobby');
  }
  host('pack',{pack:'Mixed bag'});
  assert.deepEqual(game.selectedPacks,['Mixed bag']);
});

test('Accessories work on photos and presets without changing the game revision',()=>{
  const {game,play}=room(2);
  const [a,b]=game.players;
  const revision=game.revision;
  const photo=readFileSync(__dirname+'/fixtures/webkit-solid.jpg','base64');
  play(a,'avatar',{avatar:photo,accessory:'cap'});
  const photoId=a.photoId;
  play(a,'avatar',{accessory:'crown'});
  assert.equal(a.photoId,photoId);
  assert.equal(game.view(b.token,false).players[0].accessory,'crown');
  assert.throws(()=>play(a,'avatar',{avatar:2,accessory:'<img>'}));
  assert.equal(a.photoId,photoId);
  play(a,'avatar',{avatar:4,accessory:'none'});
  assert.equal(a.photoId,undefined);
  assert.equal(game.revision,revision);
  play({token:'new'},'join',{name:'New',avatar:2,accessory:'bow'});
  assert.equal(game.players.at(-1).accessory,'bow');
});

test('Emoji reactions are temporary, limited and independent of votes and revisions',()=>{
  const {game,host,play}=room(3);
  host('start');
  confirmAll(game);
  const [a,b,c]=game.players;
  const revision=game.revision;
  assert.throws(()=>host('react',{emoji:'😂'}));
  assert.throws(()=>play({token:'visitor'},'react',{emoji:'😂'}));
  assert.throws(()=>play(b,'react',{emoji:'<script>'}));
  play(b,'react',{emoji:'👏',id:a.id});
  play(b,'react',{emoji:'😱'});
  play(c,'react',{emoji:'🧐'});
  const events=[{seq:1,emoji:'👏',player:b.id},{seq:2,emoji:'🧐',player:c.id}];
  assert.deepEqual(game.view(null,true).reactions,events);
  for (const p of [a,b,c]) assert.deepEqual(game.view(p.token,false).reactions,events);
  assert.equal(game.view('visitor',false).reactions,undefined);
  assert.equal(game.revision,revision);
  game.reactions[0].at-=5100;
  assert.deepEqual(game.view(b.token,false).reactions,events.slice(1));
  game.reactions[1].at-=5100;
  assert.deepEqual(game.view(null,true).reactions,[]);
});

test('All 48 accessory designs work individually and alongside other slots',()=>{
  const wardrobe=require('../public/accessories.js');
  const {game,play}=room(2);
  const [player,observer]=game.players;
  const revision=game.revision;
  const items=Object.entries(wardrobe.items);
  assert.equal(items.length,48);
  const outfit={head:'crown',eyes:'shades',face:'moustache',neck:'bow'};
  for (const [id,{slot}] of items) {
    play(player,'avatar',{accessory:id});
    assert.equal(player.accessory,id);
    const combined={...outfit,[slot]:id};
    const accessory=wardrobe.encode(combined);
    assert.deepEqual(wardrobe.decode(accessory),combined);
    play(player,'avatar',{accessory});
    for (const view of [game.view(null,true),game.view(observer.token,false)]) {
      assert.equal(view.players[0].accessory,accessory);
    }
  }
  assert.equal(game.revision,revision);
});

test('Layered accessories survive a photo rejoin and can be removed independently',()=>{
  const {game,play}=room(1);
  const [a]=game.players;
  const photo=readFileSync(__dirname+'/fixtures/webkit-solid.jpg','base64');
  const outfit='cowboy+hearts+whiskers+medal';
  play(a,'avatar',{avatar:photo,accessory:outfit});
  play(a,'leave');
  play(a,'join',{name:a.name,avatar:photo,accessory:outfit});
  const player=game.players[0];
  const photoId=player.photoId;
  assert.ok(photoId);
  assert.equal(player.accessory,outfit);
  play(a,'avatar',{accessory:'cowboy+whiskers+medal'});
  assert.equal(player.accessory,'cowboy+whiskers+medal');
  play(a,'avatar',{accessory:'none'});
  assert.equal(player.accessory,'none');
  assert.equal(player.photoId,photoId);
});

test('Duplicate slots and unknown or malformed outfits cannot change a profile or create one',()=>{
  const {game,play}=room(1);
  const [p]=game.players;
  play(p,'avatar',{avatar:3,accessory:'crown+shades'});
  const before=game.view(null,true);
  for (const accessory of ['crown+cap','cap+cap','shades+hearts','bow+none','bow+','+bow','','__proto__','toString','<svg>','x'.repeat(65),null,1,{},['bow']]){
    assert.throws(()=>play(p,'avatar',{avatar:12,accessory}));
    assert.throws(()=>play({token:'other'},'join',{name:'Other',accessory}));
    assert.deepEqual(game.view(null,true),before);
  }
});

test('Room scenery follows the host, persists across games and never changes a private card',()=>{
  const {game,host,play}=room(4);
  const [phone,guest]=game.players;
  assert.equal(game.view(null,false).scenery,'classic');
  assert.throws(()=>play(guest,'scenery',{scenery:'summer'}));
  for (const scenery of ['winter','summer','halloween','space','spring','classic']) {
    play(phone,'scenery',{scenery});
    for (const view of [game.view(null,true),game.view(null,false),game.view(guest.token,false)]) {
      assert.equal(view.scenery,scenery);
      assert.equal(view.theme,undefined);
    }
  }
  for(const scenery of ['<svg>',[],null,'Winter']) assert.throws(()=>host('scenery',{scenery}));
  host('scenery',{scenery:'winter'});
  host('start');
  const before=game.view(guest.token,false);
  assert.throws(()=>host('scenery',{scenery:'summer'}));
  assert.deepEqual(game.view(guest.token,false),before);
  host('lobby');
  assert.equal(game.view(guest.token,false).scenery,'winter');
});

test('Seven players get one clue each after every innocent elimination, then reset on replay',()=>{
  const {game,host,play}=room(7);
  host('start');
  confirmAll(game);
  for (let n=7;n>=3;n--) {
    const rounds=n===7?3:1;
    assert.equal(game.view(null,true).clueRounds,rounds);
    assert.equal(game.view(game.active[0].token,false).clueRounds,rounds);
    for(let i=0;i<rounds*n;i++) host('skipSpeaker');
    assert.equal(game.phase,'vote');
    const target=game.active.find(p=>p.id!==game.impostor);
    for (const voter of game.active) {
      const id=voter===target?game.impostor:target.id;
      play(voter,'vote',{id});
    }
    if(n>3) {
      assert.equal(game.view(null,true).clueRounds,1);
      host('next');
    }
  }
  assert.equal(game.phase,'end');
  host('start');
  assert.equal(game.view(null,true).clueRounds,3);
});

test('Only host controls can replace unconfirmed cards, even after the host accepts',()=>{
  const {game,play,host}=room(4);
  const [first,other]=game.players;
  host('start');
  const role=game.impostor, order=game.order.slice(), word=game.words[0];
  assert.throws(()=>play(other,'reject'));
  assert.throws(()=>play(other,'redeal'));
  assert.equal(game.words[0],word);
  play(first,'accept');
  play(first,'reject');
  assert.notEqual(game.words[0],word);
  assert.deepEqual(game.order,order);
  assert.equal(game.impostor,role);
  assert.equal(game.confirmed.size,0);
  assert.throws(()=>play(other,'reject'));
  host('reject');
  confirmAll(game);
  assert.throws(()=>host('reject'));
});

test('Device handoff needs host approval, is single-use, and preserves roles and votes',()=>{
  const {game,host,play}=room(4);
  const [first,second,third]=game.players;
  const newPhone={token:'new-phone'};
  const old=second.token;
  host('start');
  const card=game.view(old,false);
  const {code}=game.act(newPhone.token,false,{action:'returnCode'});
  assert.match(code,/^[0-9]{6}$/);
  assert.equal(game.view(newPhone.token,false).players,undefined);
  assert.throws(()=>play(third,'restoreSeat',{id:second.id,code}));
  assert.throws(()=>play(first,'restoreSeat',{id:second.id,code:'000000'}));
  play(first,'restoreSeat',{id:second.id,code});
  assert.deepEqual(game.view(newPhone.token,false),card);
  assert.equal(game.view(old,false).me,undefined);
  assert.throws(()=>host('restoreSeat',{id:third.id,code}));
  confirmAll(game);
  while(game.phase==='clues')host('skipSpeaker');
  play(second,'vote',{id:first.id});
  const next=game.returnCode('another');
  host('restoreSeat',{id:second.id,code:next});
  assert.equal(game.view('another',false).players.find(p=>p.id===second.id).voted,true);
  assert.throws(()=>play(second,'vote',{id:third.id}));
  assert.equal(game.players.length,4);
});

test('Expired return codes and codes from a joined device cannot claim seats',()=>{
  const {game,host,play}=room(3);
  const id=game.players[0].id;
  const code=game.returnCode('new');
  game.returnTickets.get(code).until=0;
  assert.throws(()=>host('restoreSeat',{id,code}));
  const fresh=game.returnCode('new');
  play({token:'new'},'join',{name:'Seat four'});
  assert.throws(()=>host('restoreSeat',{id,code:fresh}));
  assert.throws(()=>game.returnCode('new'));
});

test('All bilingual cards have a unique offline picture or visual clue',()=>{
  const cards=require('../lib/pictures/cards.json');
  const credits=new Map(require('../lib/pictures/credits.json').map(c=>[c.file,c]));
  const translations=Object.entries(require('../lib/translations.json'));
  for (const group of Object.values(groupedPacks).flat()) {
    for(const [a,b,c,d] of group.pairs) translations.push([a,b],[c,d]);
  }
  const en=new Map(translations.map(([a,b])=>[b,a]));
  const names=new Set([...Object.values(require('../lib/words.en.json')).flat(2),
    ...Object.values(require('../lib/words.json')).flat(2).map(w=>en.get(w)),
    ...translations.map(([w])=>w)]);
  assert.equal(en.size,names.size);
  assert.deepEqual(new Set(Object.keys(cards)),names);
  const seen=new Set();
  for(const name of names) {
    const file=cards[name];
    const visual=file.clue||file;
    assert.ok(!seen.has(visual),'Repeated image for '+name);
    seen.add(visual);
    if (file.clue) {
      assert.match(file.clue,/\p{Extended_Pictographic}|\p{Regional_Indicator}/u);
      continue;
    }
    assert.ok(credits.has(file),name);
    assert.ok(credits.get(file).license && credits.get(file).source);
    assert.ok(readFileSync(__dirname+'/../lib/pictures/'+file).length>100);
  }
});

test('Private pictures cannot cross seats, categories, hands, replacements or rooms',()=>{
  const {game,host,play}=room(4);
  const old=[];
  const files=require('../lib/pictures/cards.json');
  for(const wordLang of ['en','lt']){
    host('wordLang',{wordLang});
    for(const mode of ['No Word','Undercover','Chaos']){
      host('mode',{mode});
      for(const pack of ['Animals','Characters','Movies','TV shows','People','Food']){
        host('pack',{pack});
        host('start');
        for(let i=0;i<3;i++){
          if(i)host('reject');
          assert.equal(game.view(null,true).cardId,undefined);
          for(const [token,id] of old)assert.equal(game.cardFile(token,id),undefined);
          old.length=0;
          for(const [j,p] of game.players.entries()){
            const v=game.view(p.token,false);
            const art=files[wordLang==='en'?v.word:v.otherWord];
            if(!v.word || art.clue){
              assert.equal(v.pictureClue,art?.clue);
              assert.equal(v.cardId,undefined);
              continue;
            }
            assert.ok(v.cardId);
            assert.equal(game.cardFile(p.token,v.cardId),art);
            assert.equal(game.cardFile(game.players[(j+1)%4].token,v.cardId),undefined);
            old.push([p.token,v.cardId]);
          }
        }
        confirmAll(game);
        host('lobby');
        for(const [token,id] of old)assert.equal(game.cardFile(token,id),undefined);
        const first=game.players[0];
        play(first,'leave');
        play(first,'join',{name:first.name});
        assert.notEqual(game.players.at(-1).id,first.id);
      }
    }
  }
  const restart=room(4);
  restart.host('start');
  for(const [token,id] of old)assert.equal(restart.game.cardFile(token,id),undefined);
});
