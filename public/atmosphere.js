'use strict';

// Hold one detached image for this seat and deal. Private images stay out of HTTP caches.
let preparedPicture=null;
function preparePicture(id) {
  if (!id || document.hidden) {preparedPicture=null; return;}
  if (preparedPicture?.dataset.card===id) return;
  const img=new Image();
  img.dataset.card=id;
  img.alt='';
  img.draggable=false;
  img.decoding='async';
  img.src='/card/'+id;
  preparedPicture=img;
}
function showPicture(frame) {
  preparePicture(state.cardId);
  const img=preparedPicture;
  if (!img) return;
  frame.append(img);
  if (img.complete) imageStatus({target:img,type:img.naturalWidth?'load':'error'});
}

// The card itself is present only between an explicit peek and hideWord().
function privateCard() {
  const title=state.bluff?t('Your role'):t('Your word');
  const word=state.bluff?t('You’re the impostor!'):esc(localized(state.word,state.otherWord));
  const partner=state.teammate?'<span>'+t('Your teammate')+' · '+nameOf(state.teammate)+'</span>':'';
  let picture='';
  if (state.cardId) {
    picture='<span class="wordPhoto"><span>'+t('Loading picture…')+'</span></span>';
  } else if (state.pictureClue) {
    picture='<span class="wordPhoto clue"><span>'+esc(state.pictureClue)+'</span>'+t('Picture clue')+'</span>';
  }
  return '<span class="cardFront">'+picture+'<b>'+title+'</b><strong>'+word+'</strong>'+partner+
    '<small>'+t('Tap to hide')+'</small></span>';
}

// Public feedback is driven by the information this viewer can already see.
// Ballot slips carry no name, avatar, target or vote value.
function ballotBox() {
  return '<span class="ballotBox" aria-hidden="true"><span class="slot"></span>'+
    '<span class="slips"></span><span class="bin">'+icon('check')+'</span></span>';
}
function dropBallots(root,count) {
  const slot=root.querySelector('.slips');
  if (!slot || reducedMotion.matches || document.hidden) return;
  for (let i=0;i<count;i++) {
    const paper=document.createElement('i');
    slot.append(paper);
    paper.animate([
      {opacity:0,transform:'translate(-20px,-44px) rotate(-35deg)'},
      {opacity:1,transform:'translate(4px,-26px) rotate(12deg)',offset:.38},
      {opacity:1,transform:'translate(0,-19px) rotate(0)',offset:.64},
      {opacity:1,transform:'translateY(17px)'}
    ],{duration:1060,delay:i*65,fill:'both'}).onfinish=()=>paper.remove();
  }
  slot.parentNode.animate([{transform:'scale(1)'},{transform:'scale(1.09,.9)'},{transform:'scale(1)'}],
    {duration:420,delay:820});
}
function showdown(ids) {
  const players=ids.map(id=>'<span class="duelist">'+face(who(id))+'<strong>'+nameOf(id)+'</strong></span>');
  return '<div class="showdown'+(ids.length>2?' groupTie':'')+'">'+ballotBox()+
    '<b class="versus" aria-hidden="true">VS</b><div class="contenders">'+players.join('')+'</div></div>';
}
function ghostGallery() {
  const out=state.players.filter(p=>p.out);
  if (!out.length || !['clues','vote','result'].includes(state.phase)) return '';
  return '<div class="ghosts"><small>'+t('Ghosts')+'</small><div>'+out.map(p=>
    '<span title="'+esc(p.name)+'">'+face(p)+'<span>'+esc(p.name)+'</span></span>').join('')+'</div></div>';
}

function reactionMood(emoji) {
  if (['😱','🤯','💀'].includes(emoji)) return 'shock';
  if (['🤔','👀','🤫','🧐'].includes(emoji)) return 'suspect';
  if (['😂','👏'].includes(emoji)) return 'laugh';
  return 'cheer';
}
function animateFaces(id,mood) {
  if (reducedMotion.matches) return;
  for (const el of document.querySelectorAll('#playArea [data-face]')) {
    if (el.dataset.face!==id) continue;
    // Keep the avatar's ordinary blink, idle motion and equipment intact.
    if (el.dataset.mood!==mood) el.dataset.mood=mood;
    else {
      const current=el.getAnimations().find(a=>a.animationName?.startsWith('mood'));
      if (current) current.currentTime=0;
    }
  }
}
document.addEventListener('animationend',e=>{
  if (e.animationName.startsWith('mood')) delete e.target.dataset.mood;
});

// Device preferences stay on the device. Some browsers expose no vibration API.
let vibration=localStorage.getItem('oddword.vibration')!=='off';
function vibrationButton() {
  if (typeof navigator.vibrate!=='function') return '';
  return '<button data-party="vibration" aria-pressed="'+vibration+'" aria-label="'+t('Vibration')+
    '" title="'+t('Vibration')+'">'+icon('vibration')+'</button>';
}
function buzz(pattern) {
  if (vibration && !document.hidden) {
    try {navigator.vibrate?.(pattern);} catch { /* OS or browser disabled haptics */ }
  }
}
function toggleVibration(button) {
  vibration=!vibration;
  localStorage.setItem('oddword.vibration',vibration?'on':'off');
  button.setAttribute('aria-pressed',String(vibration));
  buzz(35);
}
function unlockAudio() {
  if (!window.AudioContext) return;
  try {
    audio ??= new AudioContext();
    if (audio.state==='suspended') audio.resume().catch(()=>{});
  } catch { /* Audio is optional. */ }
}

// Synthesize brief arcade effects using the existing Web Audio context. Each
// tuple describes a pitch sweep, its offset, duration and peak amplitude.
const cues={
  join:[[250,820,0,.19,.076],[640,1260,.12,.19,.036]],
  flip:[[240,90,0,.18,.04],[260,790,.28,.23,.033]],
  ballot:[[420,92,0,.1,.047],[170,56,.14,.18,.095,'triangle']],
  tie:[[90,290,0,.4,.065,'triangle'],[320,76,.32,.28,.06]],
  out:[[165,45,0,.53,.105,'triangle'],[560,145,.08,.72,.036]],
  win:[[175,840,0,.33,.06],[440,1320,.21,.46,.046],[880,1760,.4,.58,.026]]
};
function effect(name) {
  if (!audio || !sound || audio.state!=='running' || document.hidden) return;
  for (const [from,to,offset,length,level,type='sine'] of cues[name]) {
    const source=audio.createOscillator(), gain=audio.createGain(), start=audio.currentTime+offset;
    source.type=type;
    source.frequency.setValueAtTime(from,start);
    source.frequency.exponentialRampToValueAtTime(to,start+length);
    gain.gain.setValueAtTime(0,start);
    gain.gain.linearRampToValueAtTime(level,start+.014);
    gain.gain.exponentialRampToValueAtTime(.0001,start+length);
    source.connect(gain).connect(audio.destination);
    source.start(start);
    source.stop(start+length+.01);
  }
}
function verdictCue(player) {
  effect('out');
  if (player.id===state.me) buzz([110,70,180]);
}
function feedback(before,next,myTurn) {
  if (before.roomId!==next.roomId || !next.players || document.hidden) return;
  if (next.phase==='lobby' && (!before.me && next.me || before.players?.length<next.players.length)) {
    effect('join');
  } else if (myTurn) {
    ping([550,740,880]);
    buzz([65,60,65]);
  } else if (before.phase!==next.phase) {
    if (before.phase==='vote' && next.eliminated?.id!==before.eliminated?.id) effect('ballot');
    else if (next.phase==='result' && next.tied?.length) effect('tie');
    else if (next.phase==='end') effect('win');
    else ping();
  }
}

// Use the same hand-drawn badges in the picker and at the edges of the stage.
const scenes={
  classic:['Classic','<path fill="#ffda42" d="M47 6 59 32 88 35 66 54 72 83 47 69 21 83 27 54 6 35 35 32Z"/><path d="M38 43v6m17-6v6m-15 9q6 6 12 0" fill="none"/>'],
  winter:['Christmas','<path fill="#a4694b" d="M40 66h16v21H40z"/><path fill="#45c18b" d="M48 9 23 41h10L16 60h11L10 79h76L69 60h11L63 41h10Z"/><path fill="#fffaf0" d="M48 9 23 41q9 6 14-1 10 12 18 2 10 6 18-1Z"/><path fill="#ffda42" d="m48 2 5 9 11 2-8 8 2 10-10-5-10 5 2-10-8-8 11-2Z"/><circle fill="#ff7c91" cx="39" cy="55" r="5"/><circle fill="#ffda42" cx="60" cy="68" r="5"/>'],
  halloween:['Halloween','<path fill="#73da8e" d="M39 32Q53 21 39 9L55 7q9 14-4 26Z"/><path fill="#f57b32" d="M48 28C-4 5-11 93 48 81 105 93 101 7 48 28Z"/><ellipse fill="#ff9e38" cx="48" cy="54" rx="25" ry="30"/><path fill="#ffdb48" d="m23 51 9-13 9 14Zm32 1 11-14 8 13ZM26 60l17 4v5h9v-5l18-4Q48 88 26 60Z"/>'],
  summer:['Summer','<path fill="#ff9a4b" d="m48 2 10 15 18-5-1 18 17 6-10 15 10 15-18 4-2 17-17-7-11 12-10-14-18 4 2-17-15-9 12-13L7 27l18-2 4-17 13 10Z"/><circle cx="48" cy="48" r="31" fill="#ffdd4f"/><path fill="#342649" d="M20 39h24v4q-3 19-21 7Zm32 0h24l-3 11q-18 12-21-7Z"/><path d="M44 41h8M39 61q10 10 19-1m-28-14 3-3m29 3 3-3" stroke="#fffaf0" fill="none"/>'],
  space:['Outer space','<circle cx="48" cy="48" r="32" fill="#d79aff"/><path d="M27 27q24 6 35-6M42 77q26-13 37-30" stroke="#9950e3" stroke-width="8" fill="none"/><path d="M17 51C-32 99 126 36 76 33l-4-7C154 17-32 122 16 42Z" fill="#ffda42"/><path fill="#fffaf0" d="m20 6 3 8 8 3-8 3-3 8-3-8-8-3 8-3Z"/>'],
  spring:['Spring','<path fill="#ff9dc7" d="M31 32C24-5 72-5 65 32 97 12 104 61 71 55 102 82 56 103 48 71 37 106-5 81 25 55-9 60-3 13 31 32Z"/><circle fill="#ffda42" cx="48" cy="48" r="19"/><path fill="none" d="M41 43v4m14-4v4m-12 8q5 5 10 0"/>']
};
function sceneBadge(key) {
  return '<svg viewBox="0 0 96 96" class="sceneBadge" aria-hidden="true" stroke="#221831" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">'+scenes[key][1]+'</svg>';
}
function sceneryButton() {
  return btn('scenery',icon('palette')+'<span>'+t('Room theme')+'</span>'+sceneBadge(state.scenery)+
    '<strong>'+t(scenes[state.scenery][0])+'</strong>'+icon('down'),'picker sceneryPicker');
}
function chooseScenery() {
  const tiles=Object.keys(scenes).map(key=>'<button data-act="setScenery" data-scene="'+key+
    '" aria-pressed="'+(key===state.scenery)+'">'+sceneBadge(key)+'<strong>'+t(scenes[key][0])+'</strong>'+icon('check')+'</button>');
  modal('<h2>'+t('Room theme')+'</h2><p>'+t('Pick a look for every screen in the room.')+
    '</p><div class="sceneGrid">'+tiles.join('')+'</div>','sceneMenu');
}
function paintScene(next) {
  const scene=next.scenery || 'classic';
  const layer=$('#scenery');
  const phase=next.phase==='result' && next.tied?.length?'tie':next.phase;
  if (document.body.dataset.phase!==phase) document.body.dataset.phase=phase;
  if (document.body.dataset.scene===scene) return;
  document.body.dataset.scene=scene;
  const badge=sceneBadge(scene);
  $('.brand .sceneBadge')?.remove();
  if (scene!=='classic') $('.brand').insertAdjacentHTML('beforeend',badge);
  layer.innerHTML='<div class="sky"></div><div class="drift"></div><div class="horizon">'+badge+badge+'</div>';
  if (scene==='classic') return;
  const symbols={winter:'❄',summer:'○',spring:'❀',space:'✦',halloween:'✧'};
  const drift=layer.querySelector('.drift');
  for (let i=0;i<20;i++) {
    const fleck=document.createElement('i');
    fleck.textContent=i%3?symbols[scene]:'•';
    drift.append(fleck);
  }
}
