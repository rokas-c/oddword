const { randomInt, randomUUID } = require('node:crypto');
const packs = {en:{...require('./words.en.json')},lt:{...require('./words.json')}};
const ltPacks = {
  Food:'Maistas',Animals:'Gyvūnai',Places:'Vietos',Things:'Daiktai','Wild cards':'Įvairenybės',
  'Party mix':'Vakarėlis',People:'Įžymybės',Movies:'Filmai',Characters:'Veikėjai','TV shows':'Serialai'
};
const decks = {};
const themes = new Map();
const translations = Object.entries(require('./translations.json'));
const themeNames = {...ltPacks,Characters:'Veikėjai',Nature:'Gamta','Sports & games':'Sportas ir žaidimai',
  Entertainment:'Pramogos',Celebrations:'Šventės','Ideas & experiences':'Sąvokos',Valuables:'Vertybės'};
// Grouped packs keep each pair's translations and first-speaker theme together.
const groupedPacks = require('./family.json');
for (const [pack,groups] of Object.entries(groupedPacks)) {
  const enDeck=packs.en[pack]=[];
  const ltDeck=packs.lt[ltPacks[pack]]=[];
  for (const group of groups) {
    themeNames[group.en]=group.lt;
    for (const [enA,ltA,enB,ltB] of group.pairs) {
      const en=[enA,enB], lt=[ltA,ltB];
      enDeck.push(en);
      ltDeck.push(lt);
      translations.push([enA,ltA],[enB,ltB]);
      themes.set(en,group.en);
      themes.set(lt,group.lt);
    }
  }
}
const otherWords = {en:new Map(translations),lt:new Map(translations.map(([en,lt])=>[lt,en]))};
const otherThemes = new Map(Object.entries(themeNames).flatMap(([en,lt])=>[[en,lt],[lt,en]]));
// Wild cards mixes unrelated categories. Use a broad theme for each pair.
const wildThemes = {
  'Characters': ['Wizard','Vampire','Alien','Pirate','Knight','Detective','King','Dragon','Ghost','Mermaid'],
  'Nature': ['Rainbow','Winter','Snow','Thunder','Fire'],
  'Sports & games': ['Soccer','Tennis','Boxing','Chess','Ballet','Surfing'],
  'Entertainment': ['Jazz','Concert','Comedy'],
  'Celebrations': ['Birthday'],
  'Ideas & experiences': ['Dream','Magic','Whisper'],
  'Valuables': ['Gold','Treasure'],
  'Veikėjai': ['Burtininkas','Vampyras','Ateivis','Piratas','Riteris','Detektyvas','Karalius','Drakonas','Vaiduoklis','Undinė'],
  'Gamta': ['Vaivorykštė','Žiema','Sniegas','Griaustinis','Ugnis'],
  'Sportas ir žaidimai': ['Futbolas','Tenisas','Boksas','Šachmatai','Baletas','Slidinėjimas'],
  'Pramogos': ['Džiazas','Koncertas','Komedija'],
  'Šventės': ['Gimtadienis'],
  'Sąvokos': ['Sapnas','Magija','Šnabždesys'],
  'Vertybės': ['Auksas','Lobis']
};
for (const language of ['en','lt']) {
  const deck = {'Mixed bag':Object.values(packs[language]).flat()};
  for (const key of Object.keys(ltPacks)) {
    const label = language==='en' ? key : ltPacks[key];
    deck[key] = packs[language][label];
    for (const pair of deck[key]) {
      const theme = key==='Wild cards' && Object.keys(wildThemes).find(name=>pair.some(word=>wildThemes[name].includes(word)));
      if (!themes.has(pair)) themes.set(pair,theme || label);
    }
  }
  // Share the same pairs so switching packs cannot repeat a card or weight the mixed bag twice.
  const cartoons=language==='en'?'Cartoon characters':themeNames['Cartoon characters'];
  deck.Characters=deck.Characters.concat(deck['Party mix'].filter(pair=>themes.get(pair)===cartoons));
  decks[language]=deck;
}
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
    this.roomId = randomUUID();
    this.wordLang = 'en';
    this.clueRounds = 3;
    this.pack = 'Mixed bag';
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
    this.tally = null;
    this.winner = null;
    this.words = null;
    this.theme = null;
    this.impostor = null;
    this.guess = null;
    this.seenCards = new Set();
    this.order = [];
  }

  get active() {
    return this.players.filter(p => !this.out.includes(p.id));
  }

  get phoneHost() {
    return this.players.find(p=>!p.bot);
  }

  start() {
    check(this.players.length >= 3, 'At least three players are required.');
    this.lobby();
    this.dealWords();
    this.impostor = this.players[randomInt(this.players.length)].id;
    this.next();
  }

  dealWords() {
    const deck = decks[this.wordLang][this.pack];
    let left = deck.filter(pair => !this.used.has(pair));
    if (!left.length) {
      for (const pair of deck) this.used.delete(pair);
      left = deck.length>1 ? deck.filter(pair=>pair!==this.lastPair) : deck;
    }
    const pair = left[randomInt(left.length)];
    this.lastPair = pair;
    this.deal++;
    this.used.add(pair);
    this.theme = themes.get(pair);
    this.words = randomInt(2) ? pair : [...pair].reverse();
    this.seenCards.clear();
    for (const p of this.players) if (p.bot) this.seenCards.add(p.id);
  }

  next() {
    this.phase = 'clues';
    this.clueRound = 1;
    this.speakerIndex = 0;
    this.turn++;
    this.tied = [];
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
    } else if (this.clueRound < this.clueRounds) {
      this.clueRound++;
      this.speakerIndex = 0;
    } else {
      this.phase = 'vote';
    }
    this.revision++;
  }

  count() {
    check(this.votes.size, 'Wait for the first vote.');
    this.tally = this.active.map(({id}) => ({
      id, count: [...this.votes.values()].filter(v => v === id).length
    })).sort((a,b) => b.count - a.count);
    const top = this.tally.filter(x => x.count === this.tally[0].count).map(x => x.id);
    this.votes.clear();
    this.tied = [];
    this.phase = 'result';
    if (top.length > 1) {
      this.tied = top;
      return;
    }
    this.eliminate(top[0]);
  }

  eliminate(id) {
    this.tied = [];
    this.out.push(id);
    if (id === this.impostor && this.mode === 'No Word') this.phase = 'guess';
    else if (id === this.impostor) this.finish('Group');
    else if (this.active.length <= 2) this.finish('Impostor');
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
    if (this.phase==='vote') return this.active.find(p=>p.bot && !this.votes.has(p.id));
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
      const deck = decks[this.wordLang][this.pack];
      move.action = 'guess';
      move.guess = deck[randomInt(deck.length)][randomInt(2)];
    }
    this.act(bot.token,false,move);
  }

  act(token, host, {action, id, name, pack, revision, mode, guess, amount, wordLang, clueRounds}) {
    const me = this.players.find(p => p.token === token);
    const controls = host || (me && me===this.phoneHost);
    const lobby = this.phase === 'lobby';
    const result = this.phase === 'result';
    if (action === 'join' || action === 'rename') {
      check(!host && token && lobby && (action==='rename' ? me : !me), 'Wait for the next game to join.');
      check(me || this.players.length < max, 'The room is full.');
      check(typeof name === 'string');
      name = name.normalize('NFKC').replace(/[\p{Cc}\p{Cf}]/gu,'').trim().replace(/\s+/gu,' ');
      check(name.length <= 18 && /[\p{L}\p{N}\p{So}]/u.test(name), 'Enter a name with 1–18 characters.');
      check(!this.players.some(p => p!==me && p.name.toLowerCase() === name.toLowerCase()), 'That name is taken. Try another.');
      if (me) { me.name = name; return; }
      const slot = Array.from({length:max},(_,i)=>i).find(i=>!this.players.some(p=>p.slot===i));
      this.players.push({token, name, slot, id:randomUUID(), seen:Date.now()});
      return;
    }
    if (action === 'leave') {
      check(!host && lobby && me);
      this.players = this.players.filter(p => p !== me);
      return;
    }
    check(revision === this.revision, 'The game moved on. Try again.');
    if (action === 'done' || action === 'passAway') {
      check(this.phase === 'clues');
      const speaker = this.players.find(p=>p.id === this.order[this.speakerIndex]);
      if (action === 'done') {
        check(!host && me === speaker, 'Only the current speaker can pass the turn.');
      } else {
        check(controls && !speaker.bot && Date.now() - speaker.seen > awayAfter, 'The speaker is back online.');
      }
      this.finishClue();
      return;
    }
    if (action === 'peek') {
      check(!host && this.phase === 'clues' && this.active.includes(me));
      this.seenCards.add(me.id);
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
      check(this.phase === 'vote' && !host && this.active.includes(me));
      check(!this.votes.has(me.id), 'You already voted.');
      check(me.id !== id && this.active.some(p => p.id === id), 'Choose another player.');
      check(!this.tied.length || this.tied.includes(id));
      this.votes.set(me.id, id);
      if (this.votes.size === this.active.length) {
        this.count();
        this.revision++;
      }
      return;
    }
    check(controls, 'Only the host can do that.');
    // Test controls stay on the local computer, even when a phone runs the game.
    if (!host) check(['mode','skip','clueRounds','wordLang','pack','remove','start','redeal',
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
        check(lobby && ['No Word','Related Word'].includes(mode));
        this.mode = mode;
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
      case 'wordLang':
        check(lobby && ['en','lt'].includes(wordLang));
        this.wordLang = wordLang;
        break;
      case 'pack':
        check(lobby && typeof pack === 'string' && Object.hasOwn(decks[this.wordLang],pack));
        this.pack = pack;
        break;
      case 'remove':
        check(lobby && (host || id!==me.id));
        this.players = this.players.filter(p => p.id !== id);
        break;
      case 'start':
        check(lobby || this.phase === 'end');
        this.start();
        break;
      case 'redeal':
        check(this.phase==='clues' && this.turn===1);
        this.dealWords();
        this.clueRound=1;
        this.speakerIndex=0;
        break;
      case 'resetScore':
        check(lobby);
        this.score = {Group:0, Impostor:0};
        break;
      case 'open':
        check(result && this.tied.length, 'Runoff unavailable.');
        this.phase = 'vote';
        this.tally = null;
        break;
      case 'close':
        check(this.phase === 'vote');
        this.count();
        break;
      case 'next':
        check(result);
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
    const {phase,turn,pack,revision} = this;
    const state = {phase, turn, pack, revision, max, host, roomId:this.roomId, mode:this.mode, wordLang:this.wordLang, clueRounds:this.clueRounds};
    if (!host && !me) return {...state, full:this.players.length >= max};
    state.hostId=this.phoneHost?.id;
    state.controls=host || me.id===state.hostId;
    if (state.controls) {
      state.maxClueRounds = maxClueRounds;
      state.packs = Object.keys(decks[this.wordLang]);
      if (host && this.dev) state.dev = {paused:this.paused, pending:!!this.pendingBot()};
    }
    const showProgress = host || this.out.includes(me.id) || this.votes.has(me.id);
    state.players = this.players.map(({name,id,slot,seen,bot}) => ({
      name, id, slot, bot, out:this.out.includes(id), voted:showProgress && this.votes.has(id),
      away:state.controls && !bot && Date.now()-seen > awayAfter
    }));
    if (me) state.me = me.id;
    if (phase==='lobby' || phase==='end') state.score = {...this.score};
    if (phase !== 'lobby') {
      Object.assign(state,{order:this.order,tied:this.tied,tally:this.tally});
      if (phase==='clues') {
        state.deal = this.deal;
        state.clueRound = this.clueRound;
        state.speaker = this.order[this.speakerIndex];
        if (host) state.seenCards = [...this.seenCards];
      }
      if (phase === 'end') {
        const words = this.mode==='No Word' ? [this.words[0]] : this.words;
        Object.assign(state,{winner:this.winner, impostor:this.impostor, words, guess:this.guess});
      } else if (phase === 'guess') {
        state.impostor = this.impostor;
      } else if (me && !this.out.includes(me.id)) {
        if (me.id===this.impostor && this.mode==='No Word') {
          state.bluff = true;
          if (this.order[0]===me.id) state.theme = this.theme;
        } else state.word = this.words[Number(me.id === this.impostor)];
      }
    }
    // Translate only what this viewer is already allowed to see.
    const dictionary = otherWords[this.wordLang];
    if (state.word) state.otherWord = dictionary.get(state.word);
    if (state.theme) state.otherTheme = otherThemes.get(state.theme);
    if (state.words) state.otherWords = state.words.map(word=>dictionary.get(word));
    if (state.guess && this.players.some(p=>p.bot && p.id===this.impostor)) state.otherGuess=dictionary.get(state.guess);
    return state;
  }
}
module.exports = Game;
