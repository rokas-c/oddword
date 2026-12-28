const { randomInt, randomUUID } = require('node:crypto');
const cards = require('./pictures/cards.json');
const {decodePhoto} = require('./avatar.cjs');
const packs = {en:{...require('./words.en.json')},lt:{...require('./words.json')}};
const ltPacks = {
  Food:'Maistas',Animals:'Gyvūnai',Places:'Vietos',Things:'Daiktai','Wild cards':'Įvairenybės',
  'Party mix':'Vakarėlis',People:'Įžymybės',Movies:'Filmai',Characters:'Veikėjai','TV shows':'Serialai'
};
const decks = {};
const translations = Object.entries(require('./translations.json'));
const groupedPacks = require('./family.json');
for (const [pack,groups] of Object.entries(groupedPacks)) {
  const enDeck=packs.en[pack]=[];
  const ltDeck=packs.lt[ltPacks[pack]]=[];
  for (const group of groups) {
    for (const [enA,ltA,enB,ltB] of group.pairs) {
      const en=[enA,enB], lt=[ltA,ltB];
      enDeck.push(en);
      ltDeck.push(lt);
      translations.push([enA,ltA],[enB,ltB]);
    }
  }
}
const otherWords = {en:new Map(translations),lt:new Map(translations.map(([en,lt])=>[lt,en]))};
for (const language of ['en','lt']) {
  const deck = {'Mixed bag':Object.values(packs[language]).flat()};
  for (const key of Object.keys(ltPacks)) {
    const label = language==='en' ? key : ltPacks[key];
    deck[key] = packs[language][label];
  }
  // Share the same pairs without weighting the mixed bag twice.
  const cartoons=groupedPacks['Party mix'].find(g=>g.en==='Cartoon characters');
  const names=new Set(cartoons.pairs.map(row=>row[language==='en'?0:1]));
  deck.Characters=deck.Characters.concat(deck['Party mix'].filter(pair=>names.has(pair[0])));
  decks[language]=deck;
}
const modes = ['No Word','No final guess','Double Impostor','Undercover','Chaos'];
const twists = ['whisper','mime','question','twoWords','sound','rhyme'];
const wardrobe = require('../public/accessories.js');
const reactions = ['😂','🤔','👀','😱','🔥','👏','❤️','🤫','💀','🧐','🤯','🎉'];
const max = 16;
const maxClueRounds = 10;
const awayAfter = 20000;
const botNames = ['Austėja','Matas','Ieva','Kajus','Miglė','Lukas','Ema','Jonas',
  'Ugnė','Tomas','Gabija','Nojus','Liepa','Domas','Rūta','Joris','Aistė','Tadas'];

function check(ok, message = 'That action is no longer available.') {
  if (!ok) throw new Error(message);
}

class Game {
  constructor() {
    this.players = [];
    this.returnTickets = new Map();
    this.roomId = randomUUID();
    this.wordLang = 'en';
    this.scenery = 'classic';
    this.clueRounds = 3;
    this.selectedPacks = ['Mixed bag'];
    this.balanced = true;
    this.teamKnown = true;
    this.reactions = [];
    this.reactionId = 0;
    this.mode = 'No Word';
    this.used = new Set();
    this.deal = 0;
    this.score = {Group:0, Impostor:0};
    this.revision = 0;
    this.dev = false;
    this.paused = false;
    this.lobby();
  }

  lobby() {
    this.phase = 'lobby';
    this.turn = 0;
    this.out = [];
    this.votes = new Map();
    this.tied = [];
    this.tieClues = false;
    this.tally = null;
    this.winner = null;
    this.words = null;
    this.rejected = new Set();
    this.exhausted = false;
    this.impostor = null;
    this.partner = null;
    this.twist = null;
    this.guess = null;
    this.confirmed = new Set();
    this.order = [];
  }

  get pack() {
    return this.selectedPacks.length===1 ? this.selectedPacks[0] : null;
  }

  get impostors() {
    return this.partner ? [this.impostor,this.partner] : [this.impostor];
  }

  // Keep the lobby setting for rematches. After the first innocent leaves,
  // every remaining player gives just one clue before each new vote.
  get roundsThisTurn() {
    if (this.phase==='clues' && this.tied.length) return 1;
    return this.out.some(id=>!this.impostors.includes(id)) ? 1 : this.clueRounds;
  }

  get active() {
    return this.players.filter(p => !this.out.includes(p.id));
  }

  get voters() {
    return this.active.filter(p => !this.tied.includes(p.id));
  }

  get phoneHost() {
    return this.players.find(p=>!p.bot);
  }

  // Credit each player their expected share of the roles for games they played.
  // Limit the adjustment so nobody can predict or rule out the next impostor.
  roleWeight(player) {
    if (!this.balanced) return 100;
    const history=player[this.dev?'practice':'history'];
    const balance=Math.max(-2,Math.min(2,history?.balance ?? 0));
    return Math.max(1,Math.round(100 * 2**balance * (history?.last ? 0.25 : 1)));
  }

  chooseImpostor(exclude) {
    const pool=this.players.filter(p=>p.id!==exclude);
    const weights=pool.map(p=>this.roleWeight(p));
    let ticket=randomInt(weights.reduce((a,b)=>a+b,0));
    return pool.find((p,i)=>(ticket-=weights[i])<0).id;
  }

  start() {
    const double=this.mode==='Double Impostor';
    check(this.players.length >= 3, 'At least three players are required.');
    check(!double || this.players.length>=5,'Double Impostor needs at least five players.');
    this.lobby();
    this.impostor=this.chooseImpostor();
    if (double) this.partner=this.chooseImpostor(this.impostor);
    this.next();
    this.dealWords();
    const key=this.dev?'practice':'history';
    const share=this.impostors.length/this.players.length;
    for (const p of this.players) {
      const last=this.impostors.includes(p.id);
      p[key]={balance:(p[key]?.balance ?? 0)+share-Number(last),last};
    }
  }

  nextTwist() {
    if (this.mode!=='Chaos') return;
    const options=twists.filter(t=>t!==this.twist);
    this.twist=options[randomInt(options.length)];
  }

  dealWords() {
    // Some characters appear in two packs. Count each pair only once.
    const deck = [...new Set(this.selectedPacks.flatMap(key=>decks[this.wordLang][key]))];
    const allowed = word => !this.rejected.has(word) && !this.rejected.has(otherWords[this.wordLang].get(word));
    const undercover=this.mode==='Undercover';
    const available = deck.filter(pair=>undercover ? pair.every(allowed) : pair.some(allowed));
    if (!available.length) {
      this.lobby();
      this.exhausted = true;
      return;
    }
    let left = available.filter(pair=>!this.used.has(pair));
    if (!left.length) {
      for (const pair of available) this.used.delete(pair);
      left = available.length>1 ? available.filter(pair=>pair!==this.lastPair) : available;
    }
    const pair = left[randomInt(left.length)];
    this.lastPair = pair;
    this.deal++;
    // A card URL must never resolve to a different picture after a new deal.
    for (const p of this.players) p.cardId=randomUUID();
    this.used.add(pair);
    const choices = pair.filter(allowed);
    const word = choices[randomInt(choices.length)];
    this.words = undercover ? [word,pair.find(w=>w!==word)] : [word];
    this.clueRound = 1;
    this.speakerIndex = 0;
    this.confirmed = new Set(this.players.filter(p=>p.bot).map(p=>p.id));
    this.phase = this.confirmed.size===this.players.length ? 'clues' : 'confirm';
  }

  next() {
    this.phase = 'clues';
    this.clueRound = 1;
    this.speakerIndex = 0;
    this.turn++;
    this.nextTwist();
    this.tied = [];
    this.tieClues = false;
    this.tally = null;
    this.votes.clear();
    // Shuffle once per set of clue rounds, independently of roles.
    const order = this.active.map(p=>p.id);
    for (let i=order.length-1;i>0;i--) {
      const j=randomInt(i+1);
      [order[i],order[j]]=[order[j],order[i]];
    }
    this.order = order;
  }

  finishClue() {
    if (this.speakerIndex + 1 < this.order.length) {
      this.speakerIndex++;
    } else if (this.clueRound < this.roundsThisTurn) {
      this.clueRound++;
      this.nextTwist();
      this.speakerIndex = 0;
    } else {
      // If everyone tied, the extra clues lead to a fresh ordinary ballot.
      if (this.tied.length && !this.voters.length) {
        this.tied = [];
        this.tieClues = false;
      }
      this.phase = 'vote';
    }
    this.revision++;
  }

  count() {
    check(this.votes.size, 'Wait for the first vote.');
    const candidates = this.tied.length ? this.tied : this.active.map(p=>p.id);
    this.tally = candidates.map(id => ({
      id, count: [...this.votes.values()].filter(v => v === id).length
    })).sort((a,b) => b.count - a.count);
    const top = this.tally.filter(x => x.count === this.tally[0].count).map(x => x.id);
    this.votes.clear();
    this.phase = 'result';
    if (top.length > 1) {
      // Skip the immediate revote if nobody outside the tie can vote.
      this.tieClues = this.tied.length > 0 || top.length === this.active.length;
      this.tied = top;
      return;
    }
    this.eliminate(top[0]);
  }

  eliminate(id) {
    this.tied = [];
    this.tieClues = false;
    this.out.push(id);
    const remaining=this.impostors.filter(spy=>!this.out.includes(spy)).length;
    if (id === this.impostor && this.mode === 'No Word') this.phase = 'guess';
    else if (!remaining) this.finish('Group');
    else if (this.active.length <= remaining*2) this.finish('Impostor');
  }

  finish(winner) {
    this.winner = winner;
    this.phase = 'end';
    this.score[winner]++;
  }

  addBot() {
    const names = botNames.filter(name=>!this.players.some(p=>p.name.toLowerCase()===name.toLowerCase()));
    // A symbol can't match any session cookie. Bots still follow normal player rules.
    const token = Symbol('bot');
    this.act(token,false,{action:'join',name:names[randomInt(names.length)]});
    this.players.at(-1).bot = true;
  }

  pendingBot() {
    if (!this.dev) return;
    if (this.phase==='clues') return this.players.find(p=>p.bot && p.id===this.order[this.speakerIndex]);
    if (this.phase==='vote') return this.voters.find(p=>p.bot && !this.votes.has(p.id));
    if (this.phase==='guess') return this.players.find(p=>p.bot && p.id===this.impostor);
  }

  stepBot() {
    const bot = this.pendingBot();
    check(bot, 'No bot is waiting to play.');
    const move = {revision:this.revision,action:'done'};
    if (this.phase==='vote') {
      const options = this.active.filter(p=>p!==bot && (!this.tied.length || this.tied.includes(p.id)));
      move.action = 'vote';
      move.id = options[randomInt(options.length)].id;
    } else if (this.phase==='guess') {
      // Simulate a guess without looking at the secret.
      const deck = decks[this.wordLang]['Mixed bag'];
      move.action = 'guess';
      move.guess = deck[randomInt(deck.length)][randomInt(2)];
    }
    this.act(bot.token,false,move);
  }

  setAvatar(player, avatar) {
    if (Number.isInteger(avatar) && avatar>=0 && avatar<max) {
      player.slot=avatar;
      delete player.photo;
      delete player.photoId;
    } else {
      player.photo=decodePhoto(avatar);
      player.photoId=randomUUID();
    }
  }

  // The new phone shows its own short-lived code. Only a host can attach
  // that phone to an existing seat, and the previous cookie loses the seat.
  returnCode(token) {
    check(token && !this.players.some(p=>p.token===token));
    const now=Date.now();
    for(const [code,ticket] of this.returnTickets) {
      if(ticket.until<=now) this.returnTickets.delete(code);
      else if(ticket.token===token) this.returnTickets.delete(code);
    }
    check(this.returnTickets.size<128, 'Try again in a few minutes.');
    let code;
    do {code=String(randomInt(100000,1000000));} while(this.returnTickets.has(code));
    this.returnTickets.set(code,{token,until:now+180000});
    return code;
  }

  act(token, host, {action, id, name, pack, revision, mode, guess, amount, wordLang, clueRounds, avatar,
    accessory, emoji, balanced, teamKnown, scenery, code}) {
    const me = this.players.find(p => p.token === token);
    const controls = host || (me && me===this.phoneHost);
    const lobby = this.phase === 'lobby';
    const result = this.phase === 'result';
    if (action==='returnCode') {
      check(!host && !me);
      return {code:this.returnCode(token)};
    }
    if (action==='restoreSeat') {
      check(controls,'Only the host can do that.');
      const ticket=this.returnTickets.get(code);
      const seat=this.players.find(p=>p.id===id);
      check(seat && !seat.bot && seat!==me);
      check(ticket && ticket.until>Date.now() && !this.players.some(p=>p.token===ticket.token),
        'Invalid or expired code. Ask for a new code.');
      this.returnTickets.delete(code);
      seat.token=ticket.token;
      seat.seen=Date.now();
      return;
    }
    if (action==='react') {
      check(!host && me && reactions.includes(emoji));
      const now=Date.now();
      if (now-(me.reactedAt ?? 0)<1200) return;
      me.reactedAt=now;
      this.reactions.push({seq:++this.reactionId,emoji,at:now,player:me.id});
      if (this.reactions.length>48) this.reactions.shift();
      return;
    }
    if (action==='avatar' || action==='join') check(accessory===undefined || wardrobe.decode(accessory));
    if (action==='avatar') {
      check(!host && me && (avatar!==undefined || accessory!==undefined));
      if (avatar!==undefined) this.setAvatar(me,avatar);
      if (accessory!==undefined) me.accessory=accessory;
      return;
    }
    if (action === 'join' || action === 'rename') {
      check(!host && token && lobby && (action==='rename' ? me : !me), 'Wait for the next game to join.');
      check(me || this.players.length < max, 'The room is full.');
      check(typeof name === 'string');
      name = name.normalize('NFKC').replace(/[\p{Cc}\p{Cf}]/gu,'').trim().replace(/\s+/gu,' ');
      check(name.length <= 18 && /[\p{L}\p{N}\p{So}]/u.test(name), 'Enter a name with 1–18 characters.');
      check(!this.players.some(p => p!==me && p.name.toLowerCase() === name.toLowerCase()), 'That name is taken. Try another.');
      if (me) { me.name = name; return; }
      const available=Array.from({length:max},(_,i)=>i).filter(i=>!this.players.some(p=>!p.photo && p.slot===i));
      const player={token,name,slot:available[randomInt(available.length)],id:randomUUID(),seen:Date.now()};
      if (avatar!==undefined) this.setAvatar(player,avatar);
      player.accessory=accessory ?? 'none';
      for(const [code,ticket] of this.returnTickets) {
        if(ticket.token===token) this.returnTickets.delete(code);
      }
      this.players.push(player);
      return;
    }
    if (action === 'leave') {
      check(!host && lobby && me);
      this.players = this.players.filter(p => p !== me);
      return;
    }
    check(revision === this.revision, 'The game moved on. Try again.');
    if (action==='accept') {
      check(!host && this.phase==='confirm' && me && !this.confirmed.has(me.id));
      this.confirmed.add(me.id);
      if (this.confirmed.size < this.players.length) return;
      this.phase='clues';
      this.revision++;
      return;
    }
    if (action === 'done' || action === 'skipSpeaker' || action === 'passAway') {
      check(this.phase === 'clues');
      const speaker = this.players.find(p=>p.id === this.order[this.speakerIndex]);
      if (action === 'done') {
        check(!host && me === speaker, 'Only the current speaker can pass the turn.');
      } else if (action==='skipSpeaker') {
        check(controls);
      } else {
        check(controls && !speaker.bot && Date.now() - speaker.seen > awayAfter, 'The speaker is back online.');
      }
      this.finishClue();
      return;
    }
    if (action === 'guess') {
      check(!host && this.phase === 'guess' && me?.id === this.impostor);
      check(typeof guess==='string');
      guess = guess.normalize('NFKC').replace(/[\p{Cc}\p{Cf}]/gu,'').trim();
      const clean = s=>s.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
      check(guess.length <= 48 && clean(guess), 'Enter a word first.');
      this.guess = guess;
      const answers = [this.words[0],otherWords[this.wordLang].get(this.words[0])];
      this.finish(answers.some(word=>word && clean(guess)===clean(word)) ? 'Impostor' : 'Group');
      this.revision++;
      return;
    }
    if (action === 'vote') {
      const voters = this.voters;
      check(this.phase === 'vote' && !host && voters.includes(me));
      check(!this.votes.has(me.id), 'You already voted.');
      check(me.id !== id && this.active.some(p => p.id === id), 'Choose another player.');
      check(!this.tied.length || this.tied.includes(id));
      this.votes.set(me.id, id);
      if (this.votes.size === voters.length) {
        this.count();
        this.revision++;
      }
      return;
    }
    check(controls, 'Only the host can do that.');
    // Test controls stay on the local computer, even when a phone runs the game.
    if (!host) check(['mode','balanced','teamKnown','scenery','skip','clueRounds','wordLang','pack','remove','start','redeal','reject',
      'resetScore','open','close','next','lobby'].includes(action));
    switch (action) {
      case 'devOn':
        check(lobby && !this.dev);
        this.savedScore = this.score;
        this.score = {Group:0, Impostor:0};
        this.dev = true;
        this.paused = false;
        break;
      case 'devOff':
        check(this.dev);
        this.score = this.savedScore;
        this.lobby();
        this.players = this.players.filter(p=>!p.bot);
        this.dev = false;
        this.paused = false;
        break;
      case 'addBots':
        check(lobby && this.dev && Number.isInteger(amount) && amount>0 && amount<=max-this.players.length);
        for(let i=0;i<amount;i++) this.addBot();
        break;
      case 'clearBots':
        check(lobby && this.dev);
        this.players = this.players.filter(p=>!p.bot);
        break;
      case 'pauseBots':
        check(this.dev);
        this.paused = !this.paused;
        return;
      case 'stepBot':
        check(this.dev && this.paused);
        this.stepBot();
        return;
      case 'mode':
        check(lobby && modes.includes(mode));
        this.mode = mode;
        break;
      case 'balanced':
        check(lobby && typeof balanced==='boolean');
        this.balanced=balanced;
        break;
      case 'teamKnown':
        check(lobby && typeof teamKnown==='boolean' && this.mode==='Double Impostor');
        this.teamKnown=teamKnown;
        break;
      case 'skip':
        check(this.phase==='guess');
        this.finish('Group');
        this.guess = '';
        break;
      case 'clueRounds':
        check(lobby && Number.isInteger(clueRounds) && clueRounds>=1 && clueRounds<=maxClueRounds);
        this.clueRounds = clueRounds;
        break;
      case 'scenery':
        check(lobby && ['classic','winter','halloween','summer','space','spring'].includes(scenery));
        this.scenery=scenery;
        break;
      case 'wordLang':
        check(lobby && ['en','lt'].includes(wordLang));
        this.wordLang = wordLang;
        break;
      case 'pack': {
        const keys=Array.isArray(pack)?pack:[pack];
        check(lobby && keys.length>0 && keys.length<=Object.keys(ltPacks).length &&
          keys.every(k=>typeof k==='string' && Object.hasOwn(decks[this.wordLang],k)) &&
          new Set(keys).size===keys.length && (keys.length===1 || !keys.includes('Mixed bag')));
        this.selectedPacks=keys.slice();
        break;
      }
      case 'remove':
        check(lobby && (host || id!==me.id));
        this.players = this.players.filter(p => p.id !== id);
        break;
      case 'start':
        check(lobby || this.phase === 'end');
        this.start();
        break;
      case 'reject':
        check(this.phase==='confirm');
        for (const word of this.words) {
          this.rejected.add(word);
          this.rejected.add(otherWords[this.wordLang].get(word));
        }
        this.dealWords();
        break;
      case 'redeal':
        check(this.phase==='clues' && this.turn===1 && !this.tied.length);
        this.dealWords();
        break;
      case 'resetScore':
        check(lobby);
        this.score = {Group:0, Impostor:0};
        break;
      case 'open':
        check(result && this.tied.length, 'Runoff unavailable.');
        this.tally = null;
        if (this.tieClues) {
          this.nextTwist();
          this.order = this.order.filter(id=>this.tied.includes(id));
          this.speakerIndex = 0;
          this.clueRound = 1;
          this.phase = 'clues';
        } else {
          this.phase = 'vote';
        }
        break;
      case 'close':
        check(this.phase === 'vote');
        this.count();
        break;
      case 'next':
        check(result && !this.tied.length);
        this.next();
        break;
      case 'lobby':
        this.lobby();
        break;
      default: check(false);
    }
    this.revision++;
  }

  view(token, host) {
    const me = !host && this.players.find(p => p.token === token);
    if (me) me.seen = Date.now();
    const {phase,turn,revision} = this;
    const state = {phase, turn, revision, max, host, roomId:this.roomId, scenery:this.scenery, mode:this.mode, wordLang:this.wordLang, clueRounds:this.roundsThisTurn};
    if (phase==='lobby' && this.exhausted) state.exhausted=true;
    if (!host && !me) return {...state, full:this.players.length >= max};
    state.hostId=this.phoneHost?.id;
    state.minimum=this.mode==='Double Impostor'?5:3;
    if (this.mode==='Double Impostor') state.teamKnown=this.teamKnown;
    if (phase==='clues' && this.twist) state.twist=this.twist;
    // Only joined players and the shared screen reach this point.
    const cutoff=Date.now()-5000;
    state.reactions=this.reactions.filter(r=>r.at>cutoff).map(({seq,emoji,player})=>({seq,emoji,player}));
    state.controls=host || me.id===state.hostId;
    if (state.controls) {
      state.maxClueRounds = maxClueRounds;
      if (phase==='lobby') {
        state.balanced=this.balanced;
        state.selectedPacks=this.selectedPacks;
        state.pack=this.pack;
        state.packs=Object.keys(decks[this.wordLang]);
      }
      if (host && this.dev) state.dev = {paused:this.paused, pending:!!this.pendingBot()};
    }
    if (phase==='vote') state.voters=this.voters.map(p=>p.id);
    const showProgress = host || !state.voters?.includes(me.id) || this.votes.has(me.id);
    state.players = this.players.map(({name,id,slot,photoId,accessory,seen,bot}) => ({
      name, id, slot, photoId, accessory, bot, out:this.out.includes(id), voted:showProgress && this.votes.has(id),
      away:state.controls && !bot && Date.now()-seen > awayAfter
    }));
    if (me) state.me = me.id;
    if (phase==='lobby' || phase==='end') state.score = {...this.score};
    if (phase !== 'lobby') {
      Object.assign(state,{order:this.order,tied:this.tied,tally:this.tally});
      if (phase==='result' && this.tied.length) state.tieClues=this.tieClues;
      if (phase==='confirm' || phase==='clues') state.deal=this.deal;
      if (phase==='confirm' && me) state.confirmed=this.confirmed.has(me.id);
      if (phase==='clues') {
        state.clueRound = this.clueRound;
        state.speaker = this.order[this.speakerIndex];
      }
      if (this.out.length) {
        const id=this.out.at(-1);
        state.eliminated={id,impostor:this.impostors.includes(id)};
        state.caught=this.out.filter(p=>this.impostors.includes(p));
      }
      if (phase === 'end') {
        const words = this.mode==='Undercover'?this.words.slice():[this.words[0]];
        Object.assign(state,{winner:this.winner, impostor:this.impostor, impostors:this.impostors, words, guess:this.guess});
      } else if (phase === 'guess') {
        state.impostor = this.impostor;
      } else if (me && !this.out.includes(me.id)) {
        const spy=this.impostors.includes(me.id);
        if (spy && this.mode!=='Undercover') {
          state.bluff = true;
          if (this.partner && this.teamKnown) state.teammate=this.impostors.find(id=>id!==me.id);
        } else if (!state.confirmed) state.word = this.words[spy?1:0];
      }
    }
    // Translate only what this viewer is already allowed to see.
    const dictionary = otherWords[this.wordLang];
    if (state.word) {
      state.otherWord = dictionary.get(state.word);
      const art=cards[state.wordLang==='en'?state.word:state.otherWord];
      if (typeof art==='string') state.cardId=me.cardId;
      else if (art) state.pictureClue=art.clue;
    }
    if (state.words) state.otherWords = state.words.map(word=>dictionary.get(word));
    if (state.guess && this.players.some(p=>p.bot && p.id===this.impostor)) state.otherGuess=dictionary.get(state.guess);
    return state;
  }

  cardFile(token,id) {
    if (!token || !id) return;
    const state=this.view(token,false);
    if (state.cardId===id) return cards[state.wordLang==='en'?state.word:state.otherWord];
  }
}
module.exports = Game;
