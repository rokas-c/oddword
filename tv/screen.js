'use strict';
// Preserve the QR card, avatars, focus and in-flight animations on frequent
// host updates. A change of room, language or phase takes the full render path.
const tvScreen=(()=>{
  function tab(showModes){
    const tabs=box.querySelector('.roomTabs');
    if(!tabs)return;
    const scrolled=window.scrollY>0;
    modeTab=showModes;
    box.querySelector('.tvRoom').hidden=modeTab;
    box.querySelector('.tvModes').hidden=!modeTab;
    for(const button of tabs.children){
      const selected=(button.dataset.act==='mode')===modeTab;
      button.setAttribute('aria-pressed',String(selected));
      if(selected && button!==document.activeElement)button.focus({preventScroll:true});
    }
    if(scrolled)tabs.scrollIntoView({block:'nearest'});
  }
  function settings(before,next){
    if(before.urls[0]!==next.urls[0] || before.hostId!==next.hostId ||
       before.exhausted!==next.exhausted || before.score.Group!==next.score.Group ||
       before.score.Impostor!==next.score.Impostor)return false;
    if(!lobbyPlayers(before,next))return false;
    const room=box.querySelector('.tvRoom');
    const modes=box.querySelector('.tvModes');
    // Keep picker buttons (including remote focus) and update only their values.
    const label=(kind,value)=>{
      room.querySelector('[data-act='+kind+'] span').lastChild.textContent=value;
    };
    if(before.clueRounds!==next.clueRounds)label('clueRounds',roundCount(next.clueRounds));
    if(before.selectedPacks.join()!==next.selectedPacks.join())
      label('pack',next.pack?t(next.pack):next.selectedPacks.length+' '+t('selected'));
    if(before.scenery!==next.scenery){
      paintScene(next);
      const button=room.querySelector('[data-act=scenery]');
      button.querySelector('.sceneBadge').outerHTML=sceneBadge(next.scenery);
      button.querySelector('strong').textContent=t(scenes[next.scenery][0]);
    }
    if(before.mode!==next.mode || before.teamKnown!==next.teamKnown || before.balanced!==next.balanced){
      label('mode',modeLabel(next.mode));
      // Reuse the shared mode descriptions, icons and special-case rules.
      // Diff just the selection flags, switch and explanation on the live page.
      const template=document.createElement('template');
      template.innerHTML=modePanel();
      const fresh=template.content;
      const buttons=modes.querySelectorAll('[aria-pressed]');
      fresh.querySelectorAll('[aria-pressed]').forEach((el,i)=>{
        const value=el.getAttribute('aria-pressed');
        if(buttons[i].getAttribute('aria-pressed')!==value)buttons[i].setAttribute('aria-pressed',value);
      });
      const old=modes.querySelector('.switch'),toggle=fresh.querySelector('.switch');
      if(old && old.dataset.act===toggle?.dataset.act)old.setAttribute('aria-checked',toggle.getAttribute('aria-checked'));
      else {
        old?.remove();
        if(toggle)modes.querySelector('.distribution').before(toggle);
      }
      if(before.balanced!==next.balanced)modes.querySelector('.explain').textContent=fresh.querySelector('.explain').textContent;
    }
    return true;
  }
  function samePlayer(p,q){
    return q && p.id===q.id && p.name===q.name && p.out===q.out &&
      p.away===q.away && pictureKey(p)===pictureKey(q);
  }
  function votes(before,next){
    if(before.revision!==next.revision || before.turn!==next.turn ||
       before.voters.join()!==next.voters.join() ||
       !next.players.every((p,i)=>samePlayer(p,before.players[i])))return false;
    const rows=box.querySelectorAll('.ballots .person');
    const meter=box.querySelector('.meter'),close=box.querySelector('[data-act=close]');
    if(!meter || !close || rows.length!==next.voters.length)return false;
    let count=0;
    for(let i=0;i<rows.length;i++){
      const p=who(next.voters[i]);
      if(p.voted)count++;
      if(before.players.find(old=>old.id===p.id).voted===p.voted)continue;
      // The anonymous checkmark is the only changing part of the row.
      const last=rows[i].lastChild;
      last.remove();
      rows[i].insertAdjacentHTML('beforeend',p.voted?icon('check'):'…');
    }
    meter.querySelector('progress').value=count;
    meter.querySelector('span').textContent=t('Votes in · ')+count+t(' of ')+rows.length;
    close.disabled=!count;
    return true;
  }
  function lobbyPlayers(before,next){
    if(!next.players.length && !before.players.length){
      if(before.minimum!==next.minimum)box.querySelector('.empty p').textContent=next.minimum+'–16 '+t('players');
      return true;
    }
    const list=box.querySelector('.roster.lobby');
    if(!list || !next.players.length || !before.players.length ||
       list.children.length!==before.players.length)return false;
    if(before.minimum===next.minimum && before.players.length===next.players.length &&
       next.players.every((p,i)=>samePlayer(p,before.players[i])))return true;
    const old=new Map(before.players.map((p,i)=>[p.id,{p,row:list.children[i]}]));
    const needed=next.minimum-next.players.length;
    const need=needed>0?(needed===1?t('1 more player needed'):t('Players needed')+' · '+needed):t('Everyone in?');
    for(const [id,item] of old)if(!who(id))item.row.remove();
    for(const p of next.players){
      const item=old.get(p.id);
      if(samePlayer(p,item?.p))continue;
      const template=document.createElement('template');
      template.innerHTML=roster([p],'lobby');
      const row=template.content.firstElementChild.firstElementChild;
      if(item)item.row.replaceWith(row);else list.append(row);
    }
    box.querySelector('.roomTitle .badge').textContent=next.players.length+' / '+next.max;
    box.querySelector('.need').textContent=need;
    box.querySelector('[data-act=start]').disabled=needed>0;
    return true;
  }
  function speaker(before,next){
    if(before.turn!==next.turn || before.order.join()!==next.order.join() ||
       before.twist!==next.twist || !next.players.every((p,i)=>samePlayer(p,before.players[i])))return false;
    const rows=box.querySelectorAll('.roster.order .person');
    if(rows.length!==next.order.length)return false;
    const prior=before.order.indexOf(before.speaker);
    const now=next.order.indexOf(next.speaker);
    const remaining=(next.clueRounds-next.clueRound+1)*rows.length-now;
    const span=box.querySelector('.meter span');
    const previousStarter=box.querySelector('.starter');
    const badge=box.querySelector('.single>.badge');
    if(!badge||!span||!previousStarter||!box.querySelector('.upNext'))return false;
    if(!next.tied.length)badge.textContent=t('Clue round ')+next.clueRound+t(' of ')+next.clueRounds;
    span.textContent=t('Clues left before voting')+' · '+remaining;
    box.querySelector('.meter progress').value=next.clueRounds*rows.length-remaining;
    const player=who(next.speaker);
    // A fresh card restarts the spotlight shine without forcing a layout.
    const starter=previousStarter.cloneNode(true);
    starter.classList.remove('spotlight');
    starter.querySelector('.avatar').outerHTML=face(player);
    starter.querySelector('small').textContent=t('Speaking now · ')+(now+1)+t(' of ')+rows.length;
    starter.querySelector('h2').textContent=player.name;
    previousStarter.replaceWith(starter);
    const last=now===rows.length-1;
    const upNext=last&&next.clueRound===next.clueRounds?null:who(next.order[(now+1)%rows.length]);
    box.querySelector('.upNext').textContent=upNext?(last?t('Next round starts with '):t('Up next · '))+upNext.name:t('Voting opens after this clue');
    rows.forEach((row,i)=>{
      if((i<prior&&i<now)||(i>prior&&i>now))return;
      row.classList.toggle('current',i===now);
      row.querySelector('.seen,.live')?.remove();
      if(i<now)row.insertAdjacentHTML('beforeend','<span class="seen" title="'+t('Clue given')+'">'+icon('check')+'</span>');
      if(i===now)row.insertAdjacentHTML('beforeend','<span class="live">'+icon('sound')+'</span>');
    });
    return true;
  }
  function patch(before,next){
    if(!before || before.roomId!==next.roomId || before.phase!==next.phase ||
       before.deal!==next.deal ||
       before.wordLang!==next.wordLang || before.dev || next.dev)return false;
    if(next.phase==='lobby')return settings(before,next);
    if(before.scenery!==next.scenery || before.mode!==next.mode)return false;
    if(next.phase==='vote')return votes(before,next);
    if(next.phase==='clues')return speaker(before,next);
    return false;
  }
  return {patch,tab};
})();
