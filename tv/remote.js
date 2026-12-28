'use strict';
(()=>{
  let last='',returnTo='',phase='',opened=false,lastBack=0;
  const lit=(lt,en)=>language==='lt'?lt:en;
  const keyOf=b=>b?.id||JSON.stringify(b?.dataset);
  const updates=$('#tvUpdates');
  let footerFrom;
  const visibility=new IntersectionObserver(entries=>{
    for(const entry of entries)entry.target.classList.toggle('offstage',!entry.isIntersecting);
  });
  const watchRoster=new MutationObserver(records=>{
    for(const record of records){
      for(const node of record.removedNodes){
        if(node.nodeType!==1)continue;
        if(node.matches('.person'))visibility.unobserve(node);
        for(const row of node.querySelectorAll('.person'))visibility.unobserve(row);
      }
      for(const node of record.addedNodes){
        if(node.nodeType!==1)continue;
        if(node.matches('.person'))visibility.observe(node);
        for(const row of node.querySelectorAll('.person'))visibility.observe(row);
      }
    }
  });
  watchRoster.observe($('#game'),{childList:true,subtree:true});
  for(const row of document.querySelectorAll('.roster .person'))visibility.observe(row);
  let positions;
  function invalidate(){positions=null}
  window.addEventListener('resize',invalidate);
  document.addEventListener('scroll',invalidate,true);
  document.fonts.ready.then(invalidate);
  function options(){
    const scope=dialog.open?dialog:document.querySelector('#playArea');
    const items=[...scope.querySelectorAll('button:not(:disabled),input,select')].filter(b=>b.offsetWidth&&b.offsetHeight);
    if(!dialog.open)items.push(updates);
    return items;
  }
  function focus(b,rect){
    if(!b || b===document.activeElement)return;
    b.focus({preventScroll:true});
    if(b===updates)return;
    // A scroll request after focus forces style calculation even when the
    // item is fully visible. Reuse the pre-focus bounds on the normal grid.
    if(rect && !dialog.open && !b.closest('.roster') && rect.top>=20 &&
       rect.bottom<=innerHeight-88 && rect.left>=10 && rect.right<=innerWidth-10)return;
    b.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  function restore(){
    invalidate();
    if(!state)return;
    if(document.querySelector('.room,.single')){tvRoom.ready();tvUpdates.ready()}
    const open=dialog.open;
    if(!open && !$('#reveal').hidden)return;
    const changed=phase!==state.phase;
    // Native dialogs usually restored the right control already. Avoid measuring the whole room.
    if(!changed && open!==opened){
      if(open && dialog.contains(document.activeElement) && document.activeElement!==dialog){
        returnTo=last;
        opened=true;
        return;
      }
      if(!open && keyOf(document.activeElement)===returnTo){
        last=returnTo;
        opened=false;
        return;
      }
    }
    const items=options();
    const lookup=k=>items.find(b=>keyOf(b)===k);
    let target=!changed&&lookup(last);
    if(open&&!opened){
      returnTo=last;
      target=items.find(b=>b.matches('[aria-pressed=true],#seat,[data-act=confirm],[data-close=no]'))||items.find(b=>b.dataset.act!=='dismiss');
    }else if(!open&&opened)target=lookup(returnTo);
    phase=state.phase;opened=open;
    const hint=lit('Valdyti','Move')+'   ·   OK  '+lit('Pasirinkti','Select')+'   ·   ↩  '+lit('Atgal','Back');
    if($('#hints').textContent!==hint)$('#hints').textContent=hint;
    if(!items.includes(document.activeElement)||open&&!target?.matches(':focus')||changed&&document.activeElement===updates){
      const pick=sel=>items.find(b=>b.matches(sel));
      focus(target||pick('.roomTabs [aria-pressed=true]')||pick('[data-act=next],[data-act=open],[data-act=start]')||
        pick('.single button:not([data-act=lobby])')||pick('[data-act=help]')||items[0]);
    }
  }
  // The host renderer replaces controls on server updates. Restore by action
  // and player ID rather than by index so a join cannot redirect a click.
  document.addEventListener('focusin',e=>{
    if(dialog.open!==opened)return;
    if(e.target.matches('button,input,select'))last=keyOf(e.target);
  });
  const observer=new MutationObserver(restore);
  observer.observe($('#reveal'),{attributes:true,attributeFilter:['hidden']});
  observer.observe($('#game'),{childList:true});
  observer.observe($('header'),{childList:true});
  observer.observe(dialog,{childList:true,attributes:true,attributeFilter:['open']});
  // Key repeats over a stationary layout share one geometry pass. Roster
  // scrolling, dialogs, font changes and element replacement invalidate it.
  const layout=new ResizeObserver(invalidate);
  for(const el of [box,dialog,$('header')])layout.observe(el);
  const controls=new MutationObserver(()=>{
    invalidate();
    // A phone can remove the focused seat or disable Start mid-navigation.
    if(!dialog.open && $('#reveal').hidden &&
       (document.activeElement===document.body || document.activeElement?.disabled))restore();
  });
  controls.observe($('#playArea'),{subtree:true,childList:true,attributes:true,attributeFilter:['disabled','hidden']});
  controls.observe(dialog,{subtree:true,childList:true,attributes:true,attributeFilter:['disabled']});
  function move(dx,dy){
    const from=document.activeElement;
    if(!positions)positions=new Map(options().map(b=>[b,b.getBoundingClientRect()]));
    if(!positions.has(from))return restore();
    if(from===updates){
      if(dy<0||dx>0){
        const items=[...positions.keys()].filter(b=>b!==updates);
        focus(items.find(b=>keyOf(b)===footerFrom)||items.at(-1));
      }
      return;
    }
    if(from.tagName==='SELECT' && dx){
      from.selectedIndex=Math.max(0,Math.min(from.options.length-1,from.selectedIndex+dx));
      return;
    }
    const a=positions.get(from);
    let best=Infinity,choice;
    for(const [b,r] of positions){
      if(b===from||b===updates)continue;
      const x=r.left+r.width/2-a.left-a.width/2,y=r.top+r.height/2-a.top-a.height/2;
      const along=x*dx+y*dy,across=Math.abs(x*dy-y*dx);
      if(along<4)continue;
      const overlap=dx?Math.min(r.bottom,a.bottom)-Math.max(r.top,a.top):Math.min(r.right,a.right)-Math.max(r.left,a.left);
      const score=along+(overlap>0?across*.16:across*2+140);
      if(score<best){best=score;choice=b}
    }
    // Keep the fixed footer out of the game's directional grid. Down from
    // Feedback or the last control reaches it even on a scrolling screen.
    if(!dialog.open && dy>0 && (!choice || from.matches('.feedbackLink'))){
      footerFrom=keyOf(from);
      focus(updates);
    }else if(choice)focus(choice,positions.get(choice));
    else if(dy)(dialog.open?dialog:document.scrollingElement).scrollBy(0,dy*250);
  }
  function back(){
    if(Date.now()-lastBack<280)return;
    lastBack=Date.now();
    if(!state)return tvRoom.exit();
    if(!$('#reveal').hidden && !dialog.open)return $('#reveal button')?.click();
    if(dialog.open)return dialog.close();
    if(modeTab)return tvScreen.tab(false);
    modal('<h2>'+lit('Uždaryti žaidimą?','Close Oddword?')+'</h2><p>'+lit('Visi žaidėjai bus atjungti.','Everyone will be disconnected.')+'</p>'+
      '<button class="primary" data-close="no">'+lit('Tęsti žaidimą','Keep playing')+'</button>'+
      '<button class="plain" data-close="yes">'+lit('Uždaryti','Exit')+'</button>','tvExit');
  }
  dialog.addEventListener('click',e=>{
    if(e.target.dataset.close==='yes')tvRoom.exit();
    if(e.target.dataset.close==='no')dialog.close();
  });
  document.addEventListener('keydown',e=>{
    const code=e.keyCode;
    if(![13,27,37,38,39,40,10009].includes(code))return;
    if(document.activeElement?.id==='ticket' && ![38,40,10009,27].includes(code))return;
    e.preventDefault();e.stopImmediatePropagation();
    if(code===27||code===10009)return back();
    if(!state)return tvRoom.launch();
    if(!dialog.open && !$('#reveal').hidden){if(code===13 && !e.repeat)$('#reveal button')?.click();return}
    if(code===13){if(!e.repeat)document.activeElement?.click();return}
    const scroll=dialog.querySelector('.pictureCredits');
    if(dialog.open&&scroll&&(code===38||code===40)){
      (scroll.scrollHeight>scroll.clientHeight?scroll:dialog).scrollBy(0,code===38?-260:260);return;
    }
    move(Number(code===39)-Number(code===37),Number(code===40)-Number(code===38));
  },true);
  document.addEventListener('tizenhwkey',e=>{if(e.keyName==='back')back()});
  restore();
})();
