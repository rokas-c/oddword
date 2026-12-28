'use strict';
const $ = s=>document.querySelector(s);
const host = location.pathname === '/host';
const prefix = host ? '/host' : '';
const box = $('#game'), dialog = $('dialog');
let language = 'en';
// A new room starts in English. A phone may override the room in this tab.
function syncLanguage(next) {
  if (host) {
    if (next.phase==='lobby' || next.roomId!==state?.roomId) language=next.wordLang;
    return;
  }
  const saved = sessionStorage.getItem('oddword.language');
  const key = next.roomId+'/'+next.wordLang+'/';
  language=next.wordLang;
  if (saved===key+'lt' || saved===key+'en') language=saved.slice(key.length);
  else if (saved) sessionStorage.removeItem('oddword.language');
}
const localized = (original,translation)=>language===state.wordLang ? original : translation ?? original;
const t = text=>language==='lt' && Object.hasOwn(lithuanian,text) ? lithuanian[text] : text;
const modeLabel = mode=>mode==='No Word'?t('Classic'):mode==='No final guess'?t('Classic')+' · '+t('No final guess'):t(mode);
const modeInfo={
  'No Word':'One impostor bluffs without a word.',
  'Double Impostor':'Two impostors bluff together. Catch both before they match the group in number.',
  Undercover:'One player gets a related word. Nobody is told which side they’re on.',
  Chaos:'A different clue rule every round. Catch the impostor to win.'
};
const twists={
  whisper:['Whisper','Whisper your clue so everyone can just hear it.'],
  mime:['Silent movie','Act out your clue without speaking.'],
  question:['Questions only','Give your clue as a question.'],
  twoWords:['Double trouble','Give exactly two words as your clue.'],
  sound:['Sound effects','Make a sound without using words.'],
  rhyme:['Rhyme time','Give two rhyming words as your clue.']
};
let modeTab=false;
const wordLanguage = code=>code==='lt'?'Lietuvių':'English';
let state, previous, reading = false, writing = false, again = false, urlIndex = 0;
let noticeTimer, peekTimer, audio, sound = localStorage.getItem('sound') !== 'off';
let confirmAction, draft = localStorage.getItem('nickname') || '';
let screenshot = false;
const peekLabel=()=>'<span class="cardBack">'+icon('eye')+t('Tap to see your card')+'</span>';
const paths = {
  vibration:'M8 4h8v16H8zM4 7v10M1 10v4M20 7v10M23 10v4',
  palette:'M12 2a10 10 0 1 0 0 20c4 0 0-5 3-6s7 1 7-5c0-5-5-9-10-9ZM7 11h.2M10 7h.2M15 7h.2M18 11h.2',
  smile:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M8 14q4 6 8 0M9 9v.5m6-.5v.5',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
  rounds:'M12 2a10 10 0 1 1-10 10A10 10 0 0 1 12 2M12 6v6l4 2',
  globe:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20',
  upload:'M12 16V3m-5 5 5-5 5 5M3 15v4q0 2 2 2h14q2 0 2-2v-4',
  camera:'M3 7h4l2-3h6l2 3h4q1 0 1 1v11q0 1-1 1H3q-1 0-1-1V8q0-1 1-1M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  bot:'M12 3v4M10 3h4M5 7h14q2 0 2 2v10q0 2-2 2H5q-2 0-2-2V9q0-2 2-2M8 12v2m8-2v2m-6 3h4',
  pause:'M8 5v14M16 5v14',
  step:'M6 5l10 7-10 7zM19 5v14',
  screen:'M4 4h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V6q0-2 2-2M12 18v3m-4 0h8',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2.2q-2 1-2 2.4m0 3.2v.1',
  wifi:'M2 8q10-9 20 0M5.5 12q6.5-6 13 0M9 16q3-3 6 0M12 19.5v.1',
  copy:'M9 9h12v13H9zM15 5V2H3v13h2',
  play:'M6 4Q6 2 8 3L21 11Q22 12 21 13L8 21Q6 22 6 20Z',
  users:'M14 8a4.5 4.5 0 1 1-9 0 4.5 4.5 0 1 1 9 0M2 21q0-6 7.5-6T17 21M18 5q5 3 0 6M19 15q3 1 3 5',
  sound:'M3 9h4l5-5v16l-5-5H3zM16 9q3 3 0 6M19 5q7 7 0 14',
  muted:'M3 9h4l5-5v16l-5-5H3zM17 10l5 5m0-5-5 5',
  x:'M6 6l12 12M18 6L6 18', check:'M4 12l5 5L20 6',
  arrow:'M3 12h17M13 5l7 7-7 7', down:'M6 9l6 6 6-6',
  pack:'M3 7l9-5 9 5-9 5zM3 12l9 5 9-5M3 17l9 5 9-5',
  eye:'M2 12Q12 -3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  phone:'M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2M11 18h2',
  replay:'M3 11a9 9 0 1 1 2 7M3 4v7h7',
  expand:'M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6'
};
const icon = k=>'<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="'+(k==='play'?'currentColor':'none')+'" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>';
const esc = s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const btn = (act,label,cls='primary',disabled=false)=>'<button class="'+cls+'" data-act="'+act+'" '+(disabled?'disabled':'')+'>'+label+'</button>';
const crew = '<img class="crew" src="/crew.svg" alt="">';
const who = id=>state.players.find(p=>p.id===id);
const nameOf = id=>esc(who(id).name);
// Events belong to the original element, even if a newer card has replaced it.
function imageStatus({target:img,type}) {
  if (!img.matches?.('.wordPhoto img,.avatar.photo img')) return;
  const frame=img.parentElement;
  if (type==='load') {
    img.classList.add('ready');
    if (frame.matches('.wordPhoto')) frame.firstElementChild.hidden=true;
  } else if (frame.matches('.wordPhoto')) {
    if (img===preparedPicture) preparedPicture=null;
    img.remove();
    frame.firstElementChild.textContent=t('Picture unavailable');
  } else {
    frame.classList.remove('photo');
    img.outerHTML='<i></i><i></i>';
  }
}
document.addEventListener('load',imageStatus,true);
document.addEventListener('error',imageStatus,true);
const pictureKey=p=>(p.photoId ?? p.slot)+'/'+(p.accessory || 'none');
function face(p) {
  const attrs=p.id?' data-face="'+p.id+'" data-picture="'+pictureKey(p)+'"':'';
  const art=p.photoId?'<img decoding="async" src="/avatar/'+p.photoId+'" alt="">':'<i></i><i></i>';
  const gear=outfitArt(p.accessory);
  return '<span class="avatar '+(p.out?'spirit ':'')+'a'+p.slot+(p.photoId?' photo':'')+'"'+attrs+'>'+art+gear+'</span>';
}
function avatar(p) {
  if (p.id!==state.me) return face(p);
  return '<button class="editFace" data-act="editAvatar" aria-haspopup="dialog" aria-label="'+t('Change avatar')+'">'+
    face(p)+'<span class="cameraBadge">'+icon('camera')+'</span></button>';
}
function toast(msg) {
  const status = $('#toast');
  status.textContent = msg;
  status.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(()=>status.hidden=true,3200);
}
function ping(notes=[520,780]) {
  if (!audio || !sound) return;
  notes.forEach((f,i)=>{
    const a=audio.createOscillator(), g=audio.createGain(), t=audio.currentTime+i*.095;
    a.type='sine'; a.frequency.value=f;
    g.gain.setValueAtTime(.055,t); g.gain.exponentialRampToValueAtTime(.001,t+.28);
    a.connect(g).connect(audio.destination); a.start(t); a.stop(t+.3);
  });
}
let headerKey;
function header() {
  const me=state?.me && who(state.me);
  const key=JSON.stringify([language,sound,me?.id,me?.name,me&&pictureKey(me),me?.out]);
  if (key===headerKey) return;
  headerKey=key;
  document.documentElement.lang=language;
  document.title='Oddword • '+(host?t('Host screen'):t('Play'));
  $('#offline').textContent=t('Connection lost. Reconnecting…');
  const languages='<div class="languages" role="group" aria-label="'+t('Display language')+'">'+
    ['en','lt'].map(code=>'<button data-act="language" data-lang="'+code+'" lang="'+code+'" title="'+wordLanguage(code)+'" aria-label="'+wordLanguage(code)+'" aria-pressed="'+(code===language)+'">'+code.toUpperCase()+'</button>').join('')+'</div>';
  const fullscreen=host && document.fullscreenEnabled?`<button class="tool sound" data-act="fullscreen" aria-label="${t('Toggle fullscreen')}" title="${t('Toggle fullscreen')}">`+icon('expand')+'</button>':'';
  const profile=state?.me && !host ?
    '<button class="profile" data-act="editAvatar" aria-haspopup="dialog"><span class="profileFace" aria-hidden="true">'+face(who(state.me))+'</span>'+
      '<span><span class="profileName">'+nameOf(state.me)+'</span><span class="changeAvatar">'+t('Change avatar')+'</span></span></button>' :
    '<div class="label">'+(host?icon('screen')+' '+t('Host screen'):icon('phone')+' '+t('Player'))+'</div>';
  $('header').innerHTML = profile+'<nav>'+languages+fullscreen+'<button class="tool sound" aria-label="'+(sound?t('Mute'):t('Enable'))+`${t(' sounds')}" data-act="sound">`+icon(sound?'sound':'muted')+'</button>'+'<button class="tool rules" data-act="help" aria-label="'+t('How to play')+'">'+icon('help')+'<span>'+t('How to play')+'</span></button>'+'</nav>';
}
header();
function modal(body, cls='') {
  hideWord();
  dialog.className=cls;
  dialog.innerHTML=`<button data-act="dismiss" class="dismiss" aria-label="${t('Close')}">`+icon('x')+'</button>'+body;
  dialog.showModal();
}
function confirmDo(title,detail,label,action,id) {
  confirmAction = {action,id,revision:state.revision};
  modal('<h2>'+title+'</h2><p>'+detail+'</p>'+btn('confirm',label)+btn('dismiss',t('Cancel'),'plain'));
}
function help() {
  const mode=state?.mode ?? 'No Word';
  const rounds=state?.clueRounds || 3;
  const clues=language==='lt' ? (rounds===1?'1 užuominą':rounds===10?'10 užuominų':rounds+' užuominas')
    : rounds+(rounds===1?' clue':' clues');
  const steps=[
    [t('Look at your card'), t('Check your card privately. Only the host can change the word. Everyone must confirm before you speak.')],
    [t(mode==='Chaos'?'Follow the round rule':'Say one word'), t(mode==='Chaos'?'Check the new rule before each round. Keep your word secret.':'When your name appears, give one clue out loud. Never say the secret word. Then tap Done speaking.')],
    [t('Vote on your phone'), t('Before voting, each person gives ')+clues+t(', one per turn. Pick the person whose clues fit least.')]
  ];
  const role=t(['No Word','No final guess'].includes(mode)?'Everyone except the impostor gets the same word. The impostor has to blend in without knowing it.':modeInfo[mode]);
  const ending=mode==='Double Impostor'?t('Both impostors must be eliminated. There is no final guess.'):mode!=='No Word' ? t('Vote out the impostor to win.') : t('If caught, the impostor gets one guess. Stay quiet! If they guess the word, they win. Otherwise the group wins.');
  modal('<h2>'+t('How to play')+'</h2><p class="goal">'+t(mode==='Double Impostor'?'Find both impostors before they take over.':'Find the impostor before only two players remain.')+'</p>'+
    '<p>'+role+'</p><ol>'+steps.map(([title,text],i)=>'<li><strong>'+title+'</strong>'+text+
    (i===1 && mode!=='Chaos'?'<div class="example">'+t('Example: Your card says “Sea”. You could say “waves”. Someone else might say “salt”.')+'</div>':'')+'</li>').join('')+
    '</ol><details><summary>'+t('What happens after the vote?')+'</summary><p>'+ending+'</p><p>'+
    t('If the game continues, keep your cards. After an innocent player is voted out, play just one round before each new vote. Only players still in the game who are outside the tie can vote in a runoff. If the runoff ties, only those still tied give another clue each. If everyone ties, each player gives one more clue before a fresh vote.')+
    '</p></details>'+btn('credits',t('Picture credits'),'plain')+btn('dismiss',t('Got it')),'guide');
  dialog.scrollTop=0;
}
function roundCount(n) {
  if (language==='lt') return n+(n===1?' ratas':n===10?' ratų':' ratai');
  return n+(n===1?' round':' rounds');
}
function chooseSetting(kind) {
  if (kind==='clueRounds') {
    const options=Array.from({length:state.maxClueRounds},(_,i)=>
      '<button data-act="roundCount" data-count="'+(i+1)+'" aria-pressed="'+(state.clueRounds===i+1)+'">'+(i+1)+'</button>');
    modal('<h2>'+t('Rounds before voting')+'</h2><p>'+t('Each player gives one clue per round. After an innocent player is voted out, each new vote takes just one round.')+'</p><div class="roundChoices">'+options.join('')+'</div>');
    dialog.querySelector('[aria-pressed=true]').focus();
    return;
  }
  if (kind==='wordLang') {
    const options=['en','lt'].map(code=>'<button data-act="deck" data-lang="'+code+'" aria-pressed="'+(state.wordLang===code)+'"><strong>'+wordLanguage(code)+'</strong>'+(state.wordLang===code?icon('check'):'')+'</button>');
    return modal('<h2>'+t('Room language')+'</h2><p>'+t('Choose the default language for the whole room. Players can translate their own cards and menus with EN or LT.')+'</p><div class="choices">'+options.join('')+'</div>');
  }
  const notes=['All packs','Snacks & drinks','Fur, fins & feathers','Near & far','Everyday objects',
    'A little of everything','Characters, oddities & games','Stars, athletes & legends',
    'Classics & family favorites','Cartoons, heroes & fairy tales','TV classics & cartoons'];
  const options=state.packs.map((key,i)=>
    '<button data-act="togglePack" data-index="'+i+'" aria-pressed="'+state.selectedPacks.includes(key)+'"><span><strong>'+
    esc(t(key))+'</strong><small>'+esc(t(notes[i]))+'</small></span>'+icon('check')+'</button>').join('');
  modal('<h2>'+t('Word packs')+'</h2><p>'+t('Pick one or more categories.')+'</p><div class="choices">'+options+
    '</div><div class="packApply">'+btn('applyPacks',t('Use selected packs'))+'</div>','packMenu');
}
function modePanel() {
  const classic=['No Word','No final guess'].includes(state.mode);
  const items=['No Word','Double Impostor','Undercover','Chaos'];
  const art=[face({slot:0}),face({slot:1})+face({slot:2}),face({slot:3,accessory:'shades'}),face({slot:5,accessory:'crown'})];
  const cards=items.map((mode,i)=>{
    const selected=i===0?classic:mode===state.mode;
    const label=modeInfo[mode];
    return '<button data-act="chooseMode" data-mode="'+mode+'" aria-pressed="'+selected+'"><span class="modeArt">'+art[i]+
      '</span><span><strong>'+modeLabel(mode)+(i===1?' <em>5+</em>':'')+'</strong><small>'+t(label)+'</small></span>'+icon('check')+'</button>';
  }).join('');
  const toggle=(act,label,on)=>'<button class="switch" data-act="'+act+'" role="switch" aria-checked="'+on+'">'+t(label)+'<span></span></button>';
  return '<div class="modeCards">'+cards+'</div>'+
    (classic?toggle('finalGuess','Final guess',state.mode==='No Word'):state.mode==='Double Impostor'?toggle('teamKnown','Impostors know each other',state.teamKnown):'')+
    '<div class="distribution"><strong>'+t('Impostor selection')+'</strong><div>'+
    ['Balanced','Random'].map((l,i)=>'<button data-act="balance" data-value="'+i+'" aria-pressed="'+(state.balanced===(i===0))+'">'+t(l)+'</button>').join('')+
    '</div></div><p class="explain">'+t(state.balanced?'Players who have been impostors less often get better odds.':'Everyone has the same chance each game.')+'</p>';
}
function picker(kind,title,art) {
  const value=kind==='wordLang'?wordLanguage(state.wordLang):kind==='clueRounds'?roundCount(state.clueRounds):kind==='mode'?modeLabel(state.mode):state.pack?t(state.pack):state.selectedPacks.length+' '+t('selected');
  return btn(kind,icon(art)+'<span><small>'+title+'</small>'+esc(value)+'</span>'+icon('down'),'picker');
}
function qrCard() {
  if (screenshot) return `<section class="card ticket">
    <h2>${t('Scan to join')}</h2>
    <p>${icon('wifi')} ${t('Use the same Wi-Fi as the host')}</p>
    <div class="qr"><img alt="${t('Sample QR code')}" src="/host/demo.svg"></div>
    <div class="manual">${t('Demo QR code')}</div>
    <div class="address"><strong>oddword.example</strong></div>
  </section>`;
  const url=state.urls[urlIndex] || state.urls[0];
  const options=state.urls.map((u,i)=>'<option value="'+i+'" '+(i===urlIndex?'selected':'')+'>'+u.slice(7)+'</option>').join('');
  return `<section class="card ticket">
    <h2>${t('Scan to join')}</h2>
    <p>${icon('wifi')} ${url.includes('127.0.0.1')?t('Connect the computer to a network and restart'):t('Use the same Wi-Fi as the host')}</p>
    <button class="qr" data-act="expand" aria-label="${t('Enlarge QR code')}"><img alt="${t('Join at ')}${url}" src="/host/qr/${urlIndex}"><span>${icon('expand')}</span></button>
    <div class="manual">${t('or open on your phone')}</div>
    <div class="address">${state.urls.length>1?'<select id="network" aria-label="'+t('Network address')+'">'+options+'</select>':'<strong>'+url.slice(7)+'</strong>'}
    <button aria-label="${t('Copy join link')}" title="${t('Copy join link')}" data-act="copy">${icon('copy')}</button></div>
    <button class="feedbackLink" data-act="feedback" aria-haspopup="dialog">${icon('smile')}${t('Feedback & Suggestions')}</button>
  </section>`;
}
function roster(list, mode='') {
  const position=mode==='order'?state.order.indexOf(state.speaker):-1;
  return '<div class="roster '+mode+'">'+ list.map((p,i)=>{
    const title = esc(p.name), canVote=mode==='choose';
    const extra = mode==='lobby' && state.controls && p.id!==state.me ? '<button data-act="remove" data-id="'+p.id+`" aria-label="${t('Remove ')}`+title+'">'+icon('x')+'</button>'
      :mode==='order' && i<position?`<span class="seen" title="${t('Clue given')}">`+icon('check')+'</span>'
      :mode==='order' && i===position?'<span class="live">'+icon('sound')+'</span>'
      :mode==='ballots' ? (p.voted?icon('check'):'…')
      :mode==='counts'?'<b>'+state.tally[i].count+'</b>':canVote?icon('arrow'):'';
    const tag=canVote?'button':'div';
    return '<'+tag+' class="person '+(p.id===state.me?'self ':'')+(p.out?'out ':'')+(i===position?'current':'')+'" '+(canVote?'data-act="vote" data-id="'+p.id+'"':'')+'>'+
      (mode==='order'?'<b>'+(i+1)+'</b>':'')+avatar(p)+'<span class="name">'+title+(p.bot?'<span class="botTag">'+icon('bot')+` ${t('Bot')}</span>`:'')+(p.id===state.me?t(' (you)'):'')+'</span>'+
      (mode==='lobby' && p.id===state.hostId?'<span class="hostTag">'+t('Host')+'</span>':'')+
      (p.away && !p.out?`<small title="${t('Phone may be asleep')}">${t('Away')}</small>`:'')+
      extra+'</'+tag+'>';
  }).join('')+'</div>';
}
function devPanel() {
  const {dev,players,max,phase}=state;
  const count=players.filter(p=>p.bot).length;
  const space=max-players.length;
  const lobby=phase==='lobby';
  const add=amount=>'<button data-act="addBots" data-amount="'+amount+'" '+(space<amount?'disabled':'')+'>+'+amount+'</button>';
  const botActions=lobby?add(1)+add(3)+btn('clearBots',t('Clear bots'),'',!count):
    btn('stepBot',icon('step')+t('Step'),'',!dev.paused || !dev.pending);
  return `<aside class="devPanel" aria-label="${t('Test mode')}">`+
    '<div class="devLabel">'+icon('bot')+`<span>${t('Test mode')}<small>${t('Bots · ')}`+count+'</small></span></div>'+
    '<div class="devActions">'+botActions+
    btn('pauseBots',dev.paused?icon('play')+t('Resume'):icon('pause')+t('Pause'),'pauseBots')+
    (lobby?'<a href="/play" target="_blank" rel="noopener">'+icon('phone')+`${t('Play here')}</a>`:'')+
    `<button data-act="screenshot" title="${t('Screenshot mode')} (Shift + S)" aria-label="${t('Screenshot mode')}">`+icon('camera')+'</button>'+
    `<button data-act="devToggle" aria-label="${t('Exit test mode')}" title="${t('Exit test mode')} (Shift + D)">`+icon('x')+'</button></div></aside>';
}
async function toggleDev() {
  if (!host || !state || writing || dialog.open) return;
  if (!state.dev) {
    if (state.phase!=='lobby') return toast(t('Enable test mode in the lobby before starting.'));
    return send('devOn');
  }
  if (state.phase!=='lobby' && state.phase!=='end') {
    if (!state.dev.paused && state.players.some(p=>p.bot)) {
      await send('pauseBots');
    }
    return confirmDo(t('Exit test mode?'), t('This ends the game, removes bots and returns everyone else to the lobby. If you cancel, bots stay paused.'), t('End test'),'devOff');
  }
  send('devOff');
}
function toggleScreenshot() {
  if (!state?.dev || !host) return;
  screenshot=!screenshot;
  render();
  if (screenshot) toast(t('Screenshot mode. Press Shift + S to return.'));
}
document.addEventListener('keydown',e=>{
  if (!host || e.repeat || e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return;
  if (dialog.open || e.target.closest('input,textarea,select,[contenteditable]')) return;
  if (screenshot && e.key==='Escape') return toggleScreenshot();
  if (!e.shiftKey || !['KeyD','KeyS'].includes(e.code)) return;
  e.preventDefault();
  if (e.code==='KeyS' || screenshot) return toggleScreenshot();
  toggleDev();
});
function scoreboard() {
  const {Group,Impostor}=state.score;
  if (!Group && !Impostor) return '';
  const reset=state.controls && state.phase==='lobby' ? btn('resetScore',t('Reset score'),'clearScore') : '';
  return '<div class="scoreboard"><small>'+t('Games won')+'</small><div class="scores">'+
    '<span>'+t('Group')+' <b>'+Group+'</b></span><span><b>'+Impostor+'</b> '+t('Impostor')+'</span></div>'+reset+'</div>';
}
function lobby() {
  const {players,max} = state, n=players.length;
  const need=n<state.minimum ? (n===state.minimum-1?t('1 more player needed'):t('Players needed')+' · '+(state.minimum-n)) : t('Everyone in?');
  const selector = '<div class="settings">'+picker('mode',t('Mode'),'eye')+picker('clueRounds',t('Opening rounds'),'rounds')+picker('pack',t('Word packs'),'pack')+picker('wordLang',t('Room language'),'globe')+sceneryButton()+'</div>';
  const tabs='<div class="roomTabs"><button data-act="room" aria-pressed="'+!modeTab+'">'+icon('users')+t('Room')+'</button>'+
    '<button data-act="mode" aria-pressed="'+modeTab+'">'+icon('eye')+t('Game modes')+'</button></div>';
  const room='<div class="roomTitle"><h2>'+(host?t('Players'):t('You’re the host'))+'</h2><span class="badge">'+n+' / '+max+'</span></div>'+
    (n?roster(players,'lobby')+'<p class="need">'+need+'</p>':'<div class="empty">'+crew+'<h3>'+t('Waiting for players')+'<span class="dots">...</span></h3><p>'+state.minimum+'–16 '+t('players')+'</p></div>')+
    scoreboard()+selector;
  const panel='<section class="card room">'+tabs+(modeTab?modePanel()+btn('room',t('Back to room')+icon('arrow')):
    room+btn('start',icon('play')+t('Start game'),'primary',n<state.minimum)+
    (host?'':btn('help',icon('help')+t('How to play'),'learn')+playerActions()))+'</section>';
  return host?'<div class="lobby">'+qrCard()+panel+'</div>':panel;
}
function playerActions() {
  return '<div class="actions">'+btn('rename',t('Edit name'),'plain')+btn('leave',t('Leave lobby'),'plain')+'</div>';
}
function restoreDialog() {
  const options=state.players.filter(p=>!p.bot && p.id!==state.me).map(p=>
    '<option value="'+p.id+'">'+esc(p.name)+(p.away?' · '+t('Away'):'')+'</option>').join('');
  modal('<h2>'+t('Reconnect player')+'</h2><p>'+t('On the new phone, tap Rejoin game. Check the player’s name and enter the code shown on that phone. The old device will be disconnected.')+
    '</p><form id="restoreForm"><label for="seat">'+t('Player')+'</label><select required id="seat"><option value="">'+t('Choose player')+
    '</option>'+options+'</select><label for="ticket">'+t('6-digit code')+'</label><input id="ticket" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="off" placeholder="000000" required>'+
    '<p role="alert"></p>'+btn('restoreSeat',t('Reconnect player'))+'</form>','restoreDialog');
}
function join() {
  const rejoin=btn('returnCode',icon('replay')+t('Rejoin game'),'learn');
  if (state.phase!=='lobby' || state.full) return crew+'<h2>'+(state.full?t('Room full'):t('Game in progress'))+`</h2><p>${t('Stay here to join when the lobby opens.')}</p>`+rejoin;
  return crew+`<h2>${t('Join the game')}</h2><form><label for="name">${t('Your name')}</label><input id="name" name="name" autocomplete="off" placeholder="${t('Enter a nickname')}" maxlength="18" required value="`+esc(draft)+'">'+
    btn('join',t('Join game ')+icon('arrow'))+'</form>'+rejoin;
}
function playing() {
  const {phase,players,me,turn,order,tied,tally,winner,impostor} = state;
  const words=localized(state.words,state.otherWords);
  const alive = players.filter(p=>!p.out);
  const player=me && who(me);
  const out=player?.out;
  const reset = state.controls ? btn('lobby',phase==='end'?t('Back to lobby'):t('End game'),'plain'):'';
  const clues = phase==='clues';
  const card='<button class="secret'+(phase==='confirm'?' firstLook':'')+'" data-act="peek">'+peekLabel()+'</button>';
  if (phase==='confirm') {
    const change=state.controls?btn('reject',icon('replay')+t('Change word'),'redeal'):'';
    if (host || state.confirmed) return crew+'<h2>'+t('Waiting for everyone to confirm')+'</h2><p>'+t('The first round starts automatically.')+'</p>'+change+reset;
    return '<h2>'+t('Check your card')+'</h2><p>'+t('Keep your screen private.')+'</p>'+card+
      '<div class="responses">'+btn('accept',t('Confirm'))+change+'</div>'+reset;
  }
  const label=tied.length && clues?t('Tie-breaker'):clues?t('Clue round ')+state.clueRound+t(' of ')+state.clueRounds:t('Vote ')+turn+' · '+modeLabel(state.mode);
  let content = '<span class="badge">'+label+'</span>';
  const allTied=tied.length===alive.length;
  function tieMessage(extraClues) {
    if (allTied) return '<p>'+t('Everyone gives one more clue, then a fresh vote starts.')+'</p>';
    const names=new Intl.ListFormat(language).format(tied.map(nameOf));
    const message=t(extraClues?'One more clue each from ':'Tied players · ')+names+'.';
    return '<p>'+message+'</p><p>'+t(tied.includes(me)?'You’re tied. The other players will vote.':'Only players outside the tie can vote.')+'</p>';
  }
  if (clues && tied.length) content+=tieMessage(true);
  if (phase==='guess') {
    const mine=me===impostor;
    return `<span class="badge">${t('Impostor caught')}</span><h2>${t('One last guess!')}</h2>`+avatar(who(impostor))+
      (mine?`<p>${t('Guess the group’s word to steal the win.')}`+(language==='lt'?` ${t('Lithuanian accents are optional.')}`:'')+`</p><form id="guessForm"><label for="guess">${t('Your guess')}</label><input id="guess" maxlength="48" autocomplete="off" placeholder="${t('Enter your guess')}" required>`+btn('guess',t('Review guess ')+icon('arrow'))+'</form>':
      '<h3>'+nameOf(impostor)+`${t(' is the impostor.')}</h3><p>${t('Keep the word quiet while they guess on their phone.')}</p>`+
      (state.controls?btn('skip',t('Skip guess'),'primary')+reset:`<p>${t('Waiting for their guess…')}</p>`));
  }
  if (phase==='end') {
    const guess=localized(state.guess,state.otherGuess);
    let secondTitle='Impostor', secondValue=t(winner==='Group'?'Impostor caught':'Survived');
    if (state.mode==='Undercover') {
      secondTitle='Undercover word';
      secondValue=words[1];
    } else if (state.impostors.length>1) {
      secondTitle='Impostors caught';
      secondValue=state.caught.length+' / 2';
    } else if (guess!==null) {
      secondTitle='Last guess';
      secondValue=guess || t('Skipped');
    }
    const second=t(secondTitle)+'<h3>'+esc(secondValue)+'</h3>';
    const title=winner==='Group'?'Group wins!':state.impostors.length>1?'Impostors win!':'Impostor wins!';
    const culprits=state.impostors.map(id=>'<div class="culprit">'+avatar(who(id))+'<span>'+t('Impostor')+'</span><h3>'+nameOf(id)+'</h3></div>').join('');
    return winnerCup+'<span class="badge">'+t('Game over')+'</span><h2 class="victoryTitle">'+t(title)+'</h2><div class="culprits">'+culprits+'</div>'+
      (state.guess && winner==='Impostor'?`<p>${t('A correct guess stole the win!')}</p>`:'')+
      `<div class="answers"><div>${t('Group word')}<h3>`+esc(words[0])+'</h3></div><div>'+second+'</div></div>'+
      scoreboard()+`<p>${t('Final vote')}</p>`+roster(tally.map(t=>who(t.id)),'counts')+
      (state.controls?btn('start',icon('replay')+t('Play again'))+reset:`<p>${t('Waiting for the host…')}</p>`);
  }
  if (phase==='result') {
    if (tied.length) {
      content+='<h2>'+t(allTied?'Everyone tied!':state.tieClues?'Tied again!':'It’s a tie!')+'</h2>'+showdown(tied)+tieMessage(state.tieClues);
    } else {
      const result=state.eliminated.impostor?'Impostor caught! One is still in.':
        state.mode==='Double Impostor'?'They were innocent. Keep looking.':'They were innocent. The impostor is still in.';
      content+='<h2>'+nameOf(tally[0].id)+t(' is out!')+'</h2><p>'+t(result)+'</p>';
    }
    const more=language==='lt'?'Dar '+roundCount(state.clueRounds):state.clueRounds===1?'1 more round':state.clueRounds+' more rounds';
    return content+roster(tally.map(t=>who(t.id)),'counts')+(state.controls?
      (tied.length?btn('open',t(state.tieClues?'Start extra clues':'Start revote')):btn('next',more+icon('arrow')))+reset:
      `<p>${t('Waiting for the host…')}</p>`);
  }
  if (state.mode==='Double Impostor') content+='<p>'+t('Impostors left')+' · '+(2-(state.caught?.length || 0))+'</p>';
  if (state.twist) {
    const [title,rule]=twists[state.twist];
    content+='<div class="twist"><strong>'+t(title)+'</strong>'+t(rule)+'</div>';
  }
  const speaker=clues && who(state.speaker);
  const mine=clues && me===speaker.id;
  const position=clues && order.indexOf(state.speaker);
  if (clues) {
    const remaining=(state.clueRounds-state.clueRound+1)*order.length-position;
    const total=state.clueRounds*order.length;
    content+='<div class="meter"><progress aria-label="'+t('Clues given')+'" value="'+(total-remaining)+'" max="'+total+'"></progress>'+
      '<span>'+t('Clues left before voting')+' · '+remaining+'</span></div>';
    content+='<div class="starter" role="status">'+avatar(speaker)+`<div><small>${t('Speaking now · ')}`+(position+1)+t(' of ')+order.length+'</small><h2>'+esc(speaker.name)+(mine?t(', your turn!'):'')+'</h2></div><span class="voice" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span></div>';
  } else {
    content+='<h2>'+(tied.length?t('Runoff vote'):t(state.mode==='Double Impostor'?'Who are the impostors?':'Who’s the impostor?'))+'</h2>';
    if (tied.length) content+=tieMessage(false);
  }
  if (out) content+=`<p>${t('You’re out. Watch the rest of the game.')}</p>`;
  if (state.word || state.bluff) content+=card;
  if (clues) {
    const last=position===order.length-1;
    const next=last && state.clueRound===state.clueRounds?null:who(order[(position+1)%order.length]);
    if (mine) {
      content+=(state.twist?'':`<p>${t('Give one clue out loud. Keep the secret word to yourself.')}</p>`)+btn('done',t('Done speaking ')+icon('arrow'),'primary handoff');
    }
    const upNext=next?(last?t('Next round starts with '):t('Up next · '))+esc(next.name)+(next.id===me?t(' (you)'):''):t('Voting opens after this clue');
    content+='<p class="upNext">'+upNext+'</p>';
    if (state.controls) content+=btn('skipSpeaker',icon('step')+t('Skip speaker'),'learn');
    if (state.controls && turn===1 && !tied.length) content+=btn('redeal',icon('replay')+'ROLL · '+t('New word'),'redeal');
    content+=roster(order.map(who),'order');
  } else {
    const voters=state.voters.map(who);
    const votes=voters.filter(p=>p.voted).length;
    if (!voters.includes(player) || player.voted) {
      content+=ballotBox();
      content+=player?.voted?`<h3>${t('Vote locked in!')}</h3>`:'';
      content+='<div class="meter"><progress aria-label="'+t('Votes received')+'" value="'+votes+'" max="'+voters.length+'"></progress>'+
        '<span>'+t('Votes in · ')+votes+t(' of ')+voters.length+'</span></div>'+roster(voters,'ballots');
      if (state.controls) content+=btn('close',t('Close voting early'),'primary',!votes);
    } else {
      if (!tied.length) content+=`<p>${t('Choose someone to vote out.')}</p>`;
      content+=roster(alive.filter(p=>p!==player && (!tied.length || tied.includes(p.id))),'choose');
    }
  }
  return content+reset;
}
function render() {
  if (!state.dev) screenshot=false;
  if (state.phase!=='lobby' || !state.controls) modeTab=false;
  header();
  const isLobby = state.phase==='lobby';
  // A vote update can arrive mid-drop. Keep those slips in flight across renders.
  const priorBox=state.phase==='vote' && box.querySelector('.ballotBox');
  document.body.className=(host?'host':'player')+(!isLobby?' playing':'')+(state.phase==='end'?' final':'')+(state.winner==='Impostor'?' spyWin':'');
  paintScene(state);
  partyTools();
  if (state.controls && isLobby) box.innerHTML=lobby();
  else {
    let html;
    const guide=btn('help',icon('help')+t('How to play'),'learn');
    if (!host && !state.me) html=join()+(isLobby?guide:'');
    else if (isLobby) html=avatar(who(state.me))+`<h2>${t('You’re in!')}</h2><span class="badge">`+modeLabel(state.mode)+' · '+wordLanguage(language)+`</span><p>${t('Opening rounds')} · ${roundCount(state.clueRounds)}</p><p>${t('Waiting for the host to start.')}</p>`+guide+roster(state.players,'lobby')+playerActions();
    else html=playing()+ghostGallery();
    box.innerHTML='<section class="card single">'+html+(isLobby && state.me ? scoreboard() : '')+'</section>';
  }
  if (priorBox) box.querySelector('.ballotBox')?.replaceWith(priorBox);
  if (state.controls && state.players.some(p=>!p.bot && p.id!==state.me)) {
    box.querySelector('.card.room,.single')?.insertAdjacentHTML('beforeend',btn('restoreDialog',icon('phone')+t('Reconnect player'),'plain restorePlayer'));
  }
  if (state.exhausted) box.querySelector('.card.room,.single')?.insertAdjacentHTML('afterbegin','<p role="status">'+t('No words left. Choose another pack or start a new game.')+'</p>');
  if (host && state.dev && !screenshot) box.insertAdjacentHTML('afterbegin',devPanel());
}
function hideWord() {
  clearTimeout(peekTimer);
  const secret=$('.secret');
  if (secret?.classList.contains('revealed')) {
    secret.classList.remove('revealed','impostor');
    secret.innerHTML=peekLabel();
  }
}
// TV rooms signal changes. Keep polling for older hosts, lost streams and duplicate tabs.
let stream;
function watchRoom(next) {
  const url=host?window.tvRoomEvents:next?.live?'/events':null;
  if (!url || document.hidden) {
    stream?.close();
    stream=null;
  } else if (!stream && window.EventSource) {
    stream=new EventSource(url);
    stream.onmessage=()=>refresh();
  }
}
document.addEventListener('visibilitychange',()=>{
  hideWord();
  if (document.hidden) {watchRoom(null); preparePicture();}
  else {previous=null; refresh();}
});
window.addEventListener('blur',hideWord);
window.addEventListener('pagehide',hideWord);
let writeEpoch=0;
async function refresh(view) {
  const epoch=writeEpoch;
  if (reading || writing) {again=true; return;}
  reading=true;
  try {
    const r=view?null:await fetch(prefix+'/state',{signal:AbortSignal.timeout(4500)});
    if (r && !r.ok) throw Error(t('Game server unavailable'));
    const raw=view?JSON.stringify(view):await r.text();
    if (epoch!==writeEpoch || writing) return;
    $('#offline').hidden=true;
    if (raw===previous) return;
    const next=view||JSON.parse(raw);
    watchRoom(next);
    preparePicture(next.cardId);
    receiveReactions(next);
    const oldLanguage=language;
    syncLanguage(next);
    const changed=oldLanguage!==language;
    if(changed) $('#toast').hidden=true;
    if (state) {
      if (!state.me && next.me && dialog.classList.contains('returnDialog')) {
        draft=next.players.find(p=>p.id===next.me).name;
        rememberPlayer(draft);
        toast(t('Welcome back!'));
      }
      if (next.revision!==state.revision || state.me!==next.me) {
        if (dialog.open && (state.me!==next.me || (state.phase!==next.phase && !dialog.matches('.avatarEditor,.returnDialog,.restoreDialog')) || dialog.querySelector('[data-act=confirm]'))) dialog.close();
      }
      const redealt=state.deal && next.deal && next.deal!==state.deal;
      if (redealt) {
        if (!dialog.classList.contains('avatarEditor')) dialog.close();
        if (next.me) toast(t('New cards! Check yours again.'));
      }
      if (state.phase==='confirm' && next.phase!=='confirm') $('#toast').hidden=true;
      const myTurn=next.speaker && next.me===next.speaker && (redealt || next.speaker!==state.speaker);
      feedback(state,next,myTurn);
      if (next.phase!==state.phase || myTurn || redealt) {window.scrollTo(0,0); $('#playArea').scrollTop=0;}
      if (state.me && !next.me) toast(t('You left the room.'));
    }
    if (!changed && !dialog.open && !host && !next.me && state && !state.me && state.phase===next.phase && state.full===next.full && previous) {
      paintScene(next);
      state=next; previous=raw; return;
    }
    // A profile update must not reset a guess or close a privately revealed card.
    const withoutAvatars=(key,value)=>key==='slot'||key==='photoId'||key==='accessory'?undefined:value;
    if (!changed && state?.players && next.players && state.revision===next.revision &&
        JSON.stringify(state,withoutAvatars)===JSON.stringify(next,withoutAvatars)) {
      state=next;
      headerKey=null;
      for (const el of document.querySelectorAll('#playArea [data-face],#reveal [data-face]')) {
        const p=who(el.dataset.face);
        if (p && el.dataset.picture!==pictureKey(p)) el.outerHTML=face(p);
      }
      previous=raw;
      return;
    }
    const before=state;
    const guideChanged=changed || next.mode!==state?.mode || next.clueRounds!==state?.clueRounds;
    state=next;
    if (guideChanged && dialog.open && dialog.classList.contains('guide')) help();
    else if (changed && dialog.open) dialog.close();
    if (host && !state.urls[urlIndex]) urlIndex=0;
    render();
    transitions(before,next);
    previous=raw;
  } catch(e) {
    if (epoch!==writeEpoch) return;
    $('#offline').hidden=false;
    hideWord();
    if (e.name!=='TimeoutError') console.error(e);
  } finally {
    reading=false;
    if (again && !writing) {again=false; refresh();}
  }
}
async function send(action,fields={}) {
  if (writing) return;
  writing=true;
  writeEpoch++;
  let confirmed;
  try {
    const r=await fetch(prefix+'/action',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action,revision:state.revision,...fields}),signal:AbortSignal.timeout(5000)});
    const data=await r.json();
    if (!r.ok) {
      if (dialog.open && (action==='restoreSeat' || action==='avatar' && dialog.classList.contains('avatarEditor'))) dialog.querySelector('[role=alert]').textContent=t(data.error);
      else toast(t(data.error));
      if (action==='join' && data.error==='Invalid avatar. Choose another image.') localStorage.removeItem(avatarKey);
    }
    else if (action==='returnCode') {
      modal('<h2>'+t('Rejoin game')+'</h2><p>'+t('Show this code to your host. Ask them to choose Reconnect player and select your name.')+
        '</p><strong class="returnCode">'+esc(data.code)+'</strong><p>'+t('Valid for 3 minutes. Keep this screen open.')+'</p>'+
        btn('returnCode',t('New code'),'learn'),'returnDialog');
    } else if (action==='restoreSeat') {
      dialog.close();
      toast(t('Player reconnected.'));
    } else if (action==='join' || action==='rename') {
      draft=fields.name.trim();
      rememberPlayer(draft,action==='rename');
    }
    if (r.ok) confirmed=data.view;
    return r.ok;
  } catch {toast(t('Connection interrupted. Check the game before retrying.'));}
  finally {writing=false; previous=null; refresh(confirmed);}
}
document.addEventListener('invalid',e=>{
  if (e.target.id==='ticket') return e.target.setCustomValidity(t('Enter the 6-digit code.'));
  if (e.target.tagName==='INPUT') e.target.setCustomValidity(e.target.id==='guess'?t('Enter a word.'):t('Enter a name.'));
},true);
document.addEventListener('input',e=>{
  if(e.target.tagName==='INPUT') e.target.setCustomValidity('');
  if(e.target.id==='name') draft=e.target.value;
});
document.addEventListener('submit',e=>{
  e.preventDefault();
  if (e.target.id==='restoreForm') {
    send('restoreSeat',{id:$('#seat').value,code:$('#ticket').value});
  } else if (e.target.id==='guessForm') {
    const guess=$('#guess').value.trim();
    if (!/[\p{L}\p{N}]/u.test(guess)) return toast(t('Enter a word first.'));
    confirmDo(t('Guess “')+esc(guess)+t('”?'),t('You only get one chance. Check your spelling.'),t('Lock in guess'),'guess');
    confirmAction.guess=guess;
  } else if (e.target.id==='renameForm') {
    const name=$('#nickname').value;
    dialog.close();
    send('rename',{name});
  } else {
    const name=$('#name').value;
    send('join',sameProfile(name)?{name,avatar:preferredAvatar(),accessory:preferredAccessory()}:{name});
  }
});
document.addEventListener('change',e=>{
  if (e.target.id==='network') {urlIndex=Number(e.target.value); render();}
});
document.addEventListener('click',unlockAudio,{capture:true});
document.addEventListener('click',async e=>{
  const button=e.target.closest('button');
  if (!button) return;
  const {act,id}=button.dataset;
  if (!act) return;
  if (act==='language') {
    const next=button.dataset.lang;
    if (!state || writing) return;
    if (host && state.phase==='lobby' && next!==state.wordLang) return send('wordLang',{wordLang:next});
    if (language===next) return;
    const guess=$('#guess')?.value;
    language=next;
    if (!host) sessionStorage.setItem('oddword.language',state.roomId+'/'+state.wordLang+'/'+language);
    $('#toast').hidden=true;
    if (state) render(); else header();
    if ($('#guess')) $('#guess').value=guess||'';
    return;
  }
  if (act==='editAvatar') return editAvatar();
  if (act==='help') return help();
  if (act==='credits') {
    try {
      const photos=await (await fetch('/credits')).json();
      if (!dialog.open || !dialog.classList.contains('guide')) return;
      const rows=photos.map(p=>'<li><strong>'+esc(p.name.replaceAll('_',' '))+'</strong><br>'+esc(p.artist)+
        ' · '+esc(p.license)+'<br>'+esc(p.source)+'<br>'+esc(p.licenseUrl)+'</li>').join('');
      modal('<h2>'+t('Picture credits')+'</h2><p>Wikimedia Commons</p><ul class="pictureCredits">'+rows+'</ul>','photoCredits');
      dialog.scrollTop=0;
    } catch {toast(t('Game server unavailable'));}
    return;
  }
  if (act==='dismiss') return dialog.close();
  if (act==='fullscreen') {
    try {if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen();}
    catch {toast(t('Fullscreen is unavailable in this browser.'));}
    return;
  }
  if (act==='sound') {
    sound=!sound; localStorage.setItem('sound',sound?'on':'off'); header(); ping(); return;
  }
  if (!state || writing) return;
  if (act==='restoreDialog') return restoreDialog();
  if (act==='restoreSeat') return;
  if (act==='devToggle') return toggleDev();
  if (act==='start') {
    const away=state.players.filter(p=>p.away);
    if (away.length) return confirmDo(t('Is everyone still here?'),
      '<strong>'+away.map(p=>esc(p.name)).join(', ')+'</strong><br>'+t('These phones have not responded for 20 seconds. Ask the players to reopen the game or include them anyway.'),
      t('Start anyway'),act);
  }
  if (act==='screenshot') return toggleScreenshot();
  if (act==='addBots') return send('addBots',{amount:Number(button.dataset.amount)});
  if (['join','guess','save'].includes(act)) return;
  if (act==='rename') {
    modal(`<h2>${t('Edit name')}</h2><form id="renameForm"><label for="nickname">${t('Your name')}</label><input id="nickname" autocomplete="off" maxlength="18" required value="`+nameOf(state.me)+'">'+btn('save',t('Save name'))+'</form>');
    $('#nickname').select();
    return;
  }
  if (act==='scenery') return chooseScenery();
  if (act==='setScenery') {
    dialog.close();
    if (state.scenery!==button.dataset.scene) return send('scenery',{scenery:button.dataset.scene});
    return;
  }
  if (act==='deck') {
    dialog.close();
    if (state.wordLang!==button.dataset.lang) return send('wordLang',{wordLang:button.dataset.lang});
    return;
  }
  if (act==='roundCount') {
    const clueRounds=Number(button.dataset.count);
    dialog.close();
    if (clueRounds!==state.clueRounds) return send('clueRounds',{clueRounds});
    return;
  }
  if (act==='mode' || act==='room') {
    modeTab=act==='mode';
    render();
    $('.roomTabs').scrollIntoView({block:'nearest'});
    return;
  }
  if (act==='chooseMode') {
    const mode=button.dataset.mode;
    if (button.getAttribute('aria-pressed')==='true') return;
    return send('mode',{mode});
  }
  if (act==='finalGuess') return send('mode',{mode:state.mode==='No Word'?'No final guess':'No Word'});
  if (act==='teamKnown') return send('teamKnown',{teamKnown:!state.teamKnown});
  if (act==='balance') return send('balanced',{balanced:button.dataset.value==='0'});
  if (act==='pack' || act==='wordLang' || act==='clueRounds') return chooseSetting(act);
  if (act==='togglePack') {
    const items=[...dialog.querySelectorAll('[data-act=togglePack]')];
    const all=button===items[0];
    for (const item of items) {
      if (item===button) item.setAttribute('aria-pressed',String(all || item.getAttribute('aria-pressed')!=='true'));
      else if (all || item===items[0]) item.setAttribute('aria-pressed','false');
    }
    dialog.querySelector('[data-act=applyPacks]').disabled=!items.some(b=>b.getAttribute('aria-pressed')==='true');
    return;
  }
  if (act==='applyPacks') {
    const pack=[...dialog.querySelectorAll('[data-act=togglePack][aria-pressed=true]')].map(b=>state.packs[b.dataset.index]);
    dialog.close();
    return send('pack',{pack});
  }
  if (act==='redeal' || act==='reject') return confirmDo(t('Change the word for everyone?'),t('Everyone confirms a new word before round one restarts. Roles and speaking order stay the same.'),t('Change word'),act);
  if (act==='resetScore') return confirmDo(t('Reset the score?'),t('Both sides will start at zero. Players and settings stay the same.'),t('Reset score'),act);
  if (act==='skip') return confirmDo(t('Skip the last guess?'), t('The group will win immediately. Use this if the impostor can’t play.'),t('Skip guess'),act);
  if (act==='skipSpeaker') return confirmDo(t('Skip speaker')+'?',nameOf(state.speaker)+t(' will lose this turn.'),t('Skip speaker'),act);
  if (act==='feedback' && host) {
    const prompt=t('Scan to send feedback to the developer via Tally. Internet required. No account needed.');
    return modal('<h2>'+t('Feedback & Suggestions')+'</h2><p>'+prompt+
      '</p><img src="/host/feedback.svg" alt="'+t('Feedback & Suggestions')+'"><strong>'+esc(state.feedbackUrl)+'</strong>','feedbackDialog');
  }
  if (act==='expand') return modal('<img src="/host/qr/'+urlIndex+`" alt="${t('Join code')}"><h3>`+state.urls[urlIndex].slice(7)+'</h3>','bigQR');
  if (act==='copy') {
    try {await navigator.clipboard.writeText(state.urls[urlIndex]); toast(t('Join link copied!'));}
    catch {modal(`<h2>${t('Join link')}</h2><input readonly value="`+state.urls[urlIndex]+'">'); dialog.querySelector('input').select();}
    return;
  }
  if (act==='peek') {
    if (button.classList.contains('revealed')) return hideWord();
    clearTimeout(peekTimer);
    button.classList.add('revealed');
    button.classList.toggle('impostor',!!state.bluff);
    button.innerHTML=peekLabel()+privateCard();
    const frame=button.querySelector('.wordPhoto:not(.clue)');
    if (frame) showPicture(frame);
    button.querySelector('.cardBack').setAttribute('aria-hidden','true');
    effect('flip');
    if (state.phase!=='confirm') peekTimer=setTimeout(hideWord,6000);
    return;
  }
  if (act==='confirm') {
    dialog.close();
    return send(confirmAction.action,confirmAction);
  }
  if (act==='vote') return confirmDo(t('Vote for “')+nameOf(id)+t('”?'), t('Your vote is private and can’t be changed.'),t('Lock in vote'),act,id);
  if (act==='remove') return confirmDo(t('Remove “')+nameOf(id)+t('”?'), t('They can rejoin before the game starts.'),t('Remove player'),act,id);
  if (act==='close') return confirmDo(t('Close voting?'), t('Only votes already cast will count.'),t('Count votes'),act);
  if (act==='lobby' && state.phase!=='end') return confirmDo(t('End this game?'), t('Everyone will return to the lobby.'),t('End game'),act);
  send(act);
});
refresh();
let tick=0;
setInterval(()=>{
  if (document.hidden) return;
  if (stream?.readyState!==1 || ++tick>=5) {tick=0; refresh();}
},850);
