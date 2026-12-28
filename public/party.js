'use strict';
// The controls live outside the polling renderer, so a vote or reaction can't
// interrupt a picker, a card reveal, the wake lock, or a typed final guess.
const emojiNames={'😂':'Laugh','🤔':'Thinking','👀':'Watching','😱':'Shocked','🔥':'Fire','👏':'Clap','❤️':'Love','🤫':'Quiet',
  '💀':'Skull','🧐':'Suspicious','🤯':'Mind blown','🎉':'Party'};
let lastReaction=0, reactionRoom, nextReactionAt=0, cooldownTimer;
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
let awake=localStorage.getItem('oddword.awake')!=='off', sentinel, requesting=false, fallback, wakeFailed=false;
function wantsWake() {
  return awake && !document.hidden && state && (host || state.me) && !['lobby','end'].includes(state.phase);
}
function wakeLabel() {
  const button=document.querySelector('[data-party=wake]');
  if (!button) return;
  const text=!awake?'Screen sleep allowed':wakeFailed?'Retry wake lock':sentinel?'Screen awake':
    fallback && !fallback.paused?'Keep awake · fallback':'Keep screen awake';
  button.innerHTML=icon('sun')+t(text);
  button.setAttribute('aria-pressed',String(awake && !wakeFailed));
}
function releaseScreen() {
  const lock=sentinel;
  sentinel=null;
  lock?.release().catch(()=>{});
  fallback?.pause();
  wakeFailed=false;
  wakeLabel();
}
async function syncWake() {
  if (!wantsWake()) return releaseScreen();
  if (sentinel || requesting || (fallback && !fallback.paused)) return;
  requesting=true;
  wakeFailed=false;
  try {
    if (navigator.wakeLock?.request) {
      const lock=await navigator.wakeLock.request('screen');
      if (!wantsWake()) return void lock.release().catch(()=>{});
      sentinel=lock;
      lock.addEventListener('release',()=>{
        if (lock!==sentinel) return;
        sentinel=null;
        wakeFailed=!!wantsWake();
        wakeLabel();
      },{once:true});
    } else {
      // Plain HTTP on a phone typically lacks Wake Lock. Silent inline
      // playback is best effort, and is labelled separately from a native lock.
      if (!fallback) {
        fallback=document.createElement('video');
        fallback.muted=true;
        fallback.loop=true;
        fallback.playsInline=true;
        fallback.disablePictureInPicture=true;
        fallback.className='wakeVideo';
        fallback.setAttribute('aria-hidden','true');
        fallback.src='/awake.mp4';
        document.body.append(fallback);
      }
      await fallback.play();
      if (!wantsWake()) fallback.pause();
    }
  } catch {wakeFailed=!!wantsWake();}
  finally {requesting=false;wakeLabel();}
}
document.addEventListener('visibilitychange',syncWake);
window.addEventListener('pagehide',releaseScreen);
window.addEventListener('pageshow',()=>{if (typeof state!=='undefined') syncWake();});
document.addEventListener('pointerdown',()=>{
  if (wantsWake() && !sentinel && !requesting && (!fallback || fallback.paused)) syncWake();
});
function partyTools() {
  const bar=$('#gameTools');
  const showWake=(host || state.me) && !['lobby','end'].includes(state.phase);
  const old=bar.dataset.layout;
  const layout=[language,!!state.me,!!showWake].join('/');
  if (old!==layout) {
    bar.dataset.layout=layout;
    bar.hidden=!state.me && !showWake;
    const emojis=Object.entries(emojiNames).map(([emoji,label])=>
      '<button data-emoji="'+emoji+'" aria-label="'+t(label)+'">'+emoji+'</button>').join('');
    bar.innerHTML=(showWake?'<button data-party="wake"></button>':'')+(showWake && state.me?vibrationButton():'')+(state.me?
      '<button data-party="react" aria-expanded="false" aria-controls="emojiTray">'+icon('smile')+t('React')+'</button>'+
      '<div id="emojiTray" hidden>'+emojis+'</div>':'');
    wakeLabel();
    reactionCooldown();
  }
  syncWake();
}
function reactionCooldown() {
  const button=$('[data-party=react]');
  if (!button) return;
  const wait=nextReactionAt-Date.now();
  button.disabled=wait>0;
  clearTimeout(cooldownTimer);
  if (wait>0) cooldownTimer=setTimeout(reactionCooldown,wait);
}
function closeTray(){
  const tray=$('#emojiTray');
  if (tray) {
    tray.hidden=true;
    $('[data-party=react]').setAttribute('aria-expanded','false');
  }
}
document.addEventListener('keydown',e=>{if(e.key==='Escape') closeTray();});
document.addEventListener('click',async e=>{
  const button=e.target.closest('#gameTools button');
  if (!button) return closeTray();
  if (button.dataset.party==='react') {
    const tray=$('#emojiTray');
    tray.hidden=!tray.hidden;
    button.setAttribute('aria-expanded',String(!tray.hidden));
    return;
  }
  closeTray();
  if (button.dataset.party==='vibration') return toggleVibration(button);
  if (button.dataset.party==='wake') {
    awake=wakeFailed || !awake;
    localStorage.setItem('oddword.awake',awake?'on':'off');
    await syncWake();
    if (wakeFailed) toast(t('This browser could not keep the screen awake.'));
    else if (awake && !sentinel) toast(t('This browser may still let the screen sleep.'));
    return;
  }
  const emoji=button.dataset.emoji;
  if (!emoji || !state.me || Date.now()<nextReactionAt) return;
  nextReactionAt=Date.now()+1200;
  reactionCooldown();
  try {
    const response=await fetch('/action',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action:'react',emoji}),signal:AbortSignal.timeout(4500)});
    if (!response.ok) throw Error();
    // Echo through the same sequenced stream as everyone else.
    refresh();
  } catch {toast(t('Connection interrupted. Check the game before retrying.'));}
});
function receiveReactions(next) {
  if (next.roomId!==reactionRoom) {
    $('#bursts').replaceChildren();
    reactionRoom=next.roomId;
    lastReaction=0;
  }
  for (const r of next.reactions || []) {
    if (r.seq<=lastReaction || document.hidden) continue;
    lastReaction=r.seq;
    const p=next.players.find(p=>p.id===r.player);
    if (!p) continue;
    // The incoming poll may contain both the decisive vote and a reaction.
    // Wait until this screen finishes its reveal before showing the new ghost.
    const pending=p.id===next.eliminated?.id &&
      (!$('#reveal').hidden || state?.eliminated?.id!==p.id);
    showReaction(r.emoji,pending?{...p,out:false}:p);
  }
  delete next.reactions;
}
// Alternate edges first so a single reaction leaves the middle of a phone free.
let reactionLane=0;
function showReaction(emoji,player) {
  const node=document.createElement('div'), layer=$('#bursts');
  node.className='reaction';
  node.innerHTML='<span class="symbol">'+esc(emoji)+'</span>'+face(player)+'<small>'+esc(player.name)+'</small>';
  const mood=reactionMood(emoji);
  node.dataset.mood=mood;
  animateFaces(player.id,mood);
  const wide=innerWidth>820;
  const lanes=wide?[.1,.9,.24,.76,.38,.62]:[.18,.82,.5];
  const lane=reactionLane++%lanes.length;
  const pos=lanes[lane];
  const drift=pos>.5?-1:1;
  node.dataset.lane=lane;
  // Stagger simultaneous arrivals. Bound the queue on very busy screens.
  const neighbors=layer.querySelectorAll('[data-lane="'+lane+'"]');
  if (neighbors.length>=4) neighbors[0].remove();
  node.style.left=pos*100+'%';
  layer.append(node);
  const motion=!reducedMotion.matches;
  const from=motion?Math.min(3,neighbors.length)*950:0;
  if (!motion) for (const n of neighbors) n.remove();
  const frames=motion?[
    [0,0,.4,0],[.1,10,1.14,1],[.18,13,1,1],[.42,22,1,1],
    [.65,30,1,1],[.82,36,.96,1],[1,44,.8,0]
  ]:[[0,2,1,1],[.8,2,1,1],[1,2,1,0]];
  const path=frames.map(([offset,height,size,opacity],i)=>({
    offset,opacity,
    transform:'translate(calc(-50% + '+(motion?[0,5,8,17,-4,4,12][i]*drift:0)+'px),calc(-'+height+' * var(--rise,1vh))) scale('+size+')'
  }));
  node.animate(path,{duration:4200,delay:from,fill:'both'}).onfinish=()=>node.remove();
  if (motion) node.firstElementChild.animate(
    [{rotate:'-14deg'},{rotate:'12deg'},{rotate:'-14deg'}],
    {duration:1850,iterations:2,delay:from,easing:'ease-in-out'});
}

// Visual transitions are local. A skipped reveal never advances the room.
let revealTimer;
function endReveal() {
  clearTimeout(revealTimer);
  const layer=$('#reveal');
  layer.hidden=true;
  layer.replaceChildren();
  $('#playArea').inert=false;
}
function elimination(player,spy) {
  const layer=$('#reveal');
  layer.hidden=false;
  layer.innerHTML='<button class="revealStage" aria-label="'+t('Skip reveal')+'">'+
    '<span class="rays"></span><span class="beams"></span>'+
    '<span class="countdown" aria-hidden="true"><em>'+t('Votes are in!')+'</em><b>3</b><b>2</b><b>1</b>'+ballotBox()+'</span>'+
    '<span class="revealCard '+(spy?'caught':'innocent')+'">'+face(player)+
    '<strong>'+esc(player.name)+'</strong><span class="verdict">'+t(spy?'Impostor caught!':'Innocent')+'</span></span>'+
    '<small>'+t('Tap to skip')+'</small></button>';
  $('#playArea').inert=true;
  closeTray();
  const stage=layer.firstElementChild;
  dropBallots(stage,1);
  let sounded=false;
  const verdict=()=>{
    if (!sounded) verdictCue(player);
    sounded=true;
  };
  stage.querySelector('.verdict').addEventListener('animationstart',verdict,{once:true});
  const finish=()=>{
    if (!stage.isConnected) return;
    endReveal();
    verdict();
    if (state.phase==='end') {effect('win'); celebrate();}
    else enter('.single>h2,.single>.badge');
  };
  stage.onclick=finish;
  stage.focus({preventScroll:true});
  stage.addEventListener('animationend',e=>{if(e.animationName==='curtain') finish();});
  revealTimer=setTimeout(finish,7000);
}

let partyFrame;
function stopParty() {
  cancelAnimationFrame(partyFrame);
  document.querySelector('.confetti')?.remove();
}
document.addEventListener('visibilitychange',()=>{if (document.hidden) stopParty();});

// A pair of paper cannons followed by two smaller volleys of stars and ribbons.
function celebrate() {
  stopParty();
  if (reducedMotion.matches || document.hidden) return;
  enter('.winnerCup,.victoryTitle,.culprit,.answers>div,.scoreboard',110);
  const canvas=document.createElement('canvas');
  canvas.className='confetti';
  canvas.setAttribute('aria-hidden','true');
  const density=Math.min(1,1280/innerWidth);
  canvas.width=Math.round(innerWidth*density);
  canvas.height=Math.round(innerHeight*density);
  document.body.append(canvas);
  const ctx=canvas.getContext('2d');
  const colors=state.winner==='Group'?['#ffda42','#42e8ac','#52caff','#fffaf0']:['#fc739d','#bb88ff','#ffda42','#fffaf0'];
  const pieces=Array.from({length:Math.min(260,Math.ceil(innerWidth/2.5))},(_,i)=>{
    const side=i%2, wave=Math.floor((i%6)/2);
    return {
      x:side,y:wave===1?.58:.86,
      dx:(side?-1:1)*(.08+Math.random()*.93),height:.24+Math.random()*.77,
      spin:3+Math.random()*6,delay:wave*1.35+Math.random()*.45,
      color:colors[i%colors.length],shape:i%5,life:3+Math.random()*1.5
    };
  });
  const star=new Path2D('M0 -10 L3 -3 10 0 3 3 0 10 -3 3 -10 0 -3 -3 Z');
  const start=performance.now();
  let last=start,next=start,slow=0;
  function frame(now) {
    const age=(now-start)/1000;
    if (age>7.7 || state.phase!=='end' || document.hidden) return stopParty();
    partyFrame=requestAnimationFrame(frame);
    // Drop to 30 draws/s only after sustained pressure. Physics still follows elapsed time.
    if (slow<8) slow=now-last>22?slow+1:Math.max(0,slow-1);
    last=now;
    if (now+1<next) return;
    const interval=1000/(slow===8?30:60);
    next=Math.max(next+interval,now);
    ctx.resetTransform();
    ctx.clearRect(0,0,canvas.width,canvas.height);
    for (const p of pieces) {
      const t=age-p.delay;
      if (t<0 || t>p.life) continue;
      const progress=t/p.life;
      const rise=1-Math.exp(-3.2*t);
      const x=p.x+p.dx*(1-Math.exp(-1.1*t));
      const y=p.y-p.height*rise+(1.15-p.y+p.height)*progress*progress;
      const c=density*Math.cos(p.spin*t),s=density*Math.sin(p.spin*t);
      ctx.setTransform(c,s,-s,c,x*canvas.width+12*s,y*canvas.height);
      if (p.shape===1) ctx.strokeStyle=p.color;
      else ctx.fillStyle=p.color;
      if (p.shape===0) ctx.fill(star);
      else if (p.shape===1) {
        ctx.beginPath();
        ctx.lineWidth=3;
        const bend=11*Math.sin(t*5);
        ctx.moveTo(0,-11);
        ctx.bezierCurveTo(bend,-7,-bend,7,0,11);
        ctx.stroke();
      } else ctx.fillRect(-5,-3,10,6*Math.cos(t*9));
    }
  }
  partyFrame=requestAnimationFrame(frame);
}

function enter(selector,stagger=70,root=document) {
  if (reducedMotion.matches || document.hidden) return;
  root.querySelectorAll(selector).forEach((el,i)=>{
    el.animate([
      {opacity:0,transform:'translateY(14px) rotate(-3deg) scale(.91)'},
      {opacity:1,transform:'translateY(-3px) rotate(1deg) scale(1.025)',offset:.64},
      {opacity:1,transform:'none'}
    ],{duration:760,delay:Math.min(i,6)*stagger,easing:'ease-out',fill:'backwards'});
  });
}
function transitions(before,next) {
  const sameRoom=before && before.roomId===next.roomId && before.players && next.players;
  const changed=!sameRoom || before.phase!==next.phase || before.turn!==next.turn;
  if (changed) {
    endReveal();
    if (before?.phase==='end') stopParty();
  }
  if (sameRoom && next.phase==='vote' && !changed) {
    const added=next.players.filter(p=>p.voted && !before.players.some(old=>old.id===p.id && old.voted));
    if (added.length) {
      effect('ballot');
      dropBallots(box,added.length);
    }
  }
  if (!sameRoom || document.hidden) return;
  if (changed && next.eliminated && next.eliminated.id!==before.eliminated?.id) {
    const player=who(next.eliminated.id);
    if (!dialog.open && !reducedMotion.matches) return elimination(player,next.eliminated.impostor);
    verdictCue(player);
    if (next.phase==='end') effect('win');
  }
  if (reducedMotion.matches) return;
  if (next.phase==='end' && changed) celebrate();
  if (changed && next.phase==='result' && next.tied?.length) {
    document.querySelector('.showdown')?.classList.add('clash');
    dropBallots(box,1);
  }
  if (next.phase==='lobby' || next.phase==='vote') {
    for (const person of document.querySelectorAll('.roster .person')) {
      const id=person.querySelector('[data-face]')?.dataset.face;
      const prior=before.players.find(p=>p.id===id);
      if (!prior || (next.phase==='vote' && who(id)?.voted && !prior.voted)) enter('.avatar,.icon',55,person);
    }
  }
  if (next.phase==='clues' && (changed || before.speaker!==next.speaker || before.clueRound!==next.clueRound)) {
    enter('.twist,.starter,.current');
    document.querySelector('.starter')?.classList.add('spotlight');
  } else if (next.phase==='vote' && changed) enter('.single>h2,.choose .person');
  else if (next.phase==='result' && changed) enter('.single>h2,.counts .person');
  else if (next.phase==='confirm' && (changed || before.deal!==next.deal)) enter('.single>h2,.secret');
  else if (next.phase==='vote' && next.me && who(next.me).voted && !before.players.find(p=>p.id===next.me)?.voted) enter('.single>h3');
}

const winnerCup='<svg aria-hidden="true" class="winnerCup" viewBox="0 0 128 84" stroke="#221831" stroke-width="4" stroke-linejoin="round">'+
  '<path fill="#ffb434" d="M43 16H22Q22 51 54 46L50 37Q32 37 32 25H43ZM85 16H106Q106 51 74 46L78 37Q96 37 96 25H85ZM59 51H69L71 67H57Z"/>'+
  '<path fill="#ffda42" d="M37 9H91Q91 56 64 56T37 9ZM48 65H80L85 76H43Z"/>'+
  '<path d="M46 16Q46 27 50 34" fill="none" stroke="#fffaf0" stroke-linecap="round"/>'+
  '<path fill="#fffaf0" stroke-width="3" d="M64 16L69 25L79 26L71 33L73 43L64 38L55 43L57 33L49 26L59 25Z"/>'+
  '<path fill="#ffda42" stroke-width="2.5" d="M20 43L24 54L34 58L24 62L20 73L16 62L6 58L16 54ZM108 40L111 48L120 51L111 54L108 63L105 54L97 51L105 48Z"/></svg>';
