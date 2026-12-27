'use strict';
// A desktop-only release, draft or mismatched file cannot announce a TV update.
const tvUpdates=(()=>{
  const button=$('#tvUpdates'),status=$('#tvStatus');
  const current=$('#tvVersion').textContent;
  const valid=/^v\d{1,5}\.\d{1,5}\.\d{1,5}$/;
  const cacheKey='oddword.tv.latest',interval=2*60*60*1000;
  let latest='',nextCheck=0,started=false,busy=false,timer,locale;
  const tr=(en,lt)=>language==='lt'?lt:en;
  function newer(version){
    const installed=current.slice(1).split('.').map(Number);
    const candidate=version.slice(1).split('.').map(Number);
    for(let i=0;i<3;i++)if(candidate[i]!==installed[i])return candidate[i]>installed[i];
    return false;
  }
  function paint(){
    const available=latest && newer(latest);
    button.dataset.status=busy?'checking':!latest?'unknown':available?'available':'current';
    status.textContent=busy?tr('Checking…','Tikrinama…'):
      !latest?tr('Check failed','Patikrinti nepavyko'):
      available?tr('Update ','Atnaujinti į ')+latest:tr('Up to date','Naujausia versija');
    if(!dialog.open || !dialog.classList.contains('tvUpdateDialog'))return;
    dialog.querySelector('h2').textContent=busy?tr('Checking for updates…','Tikrinama, ar yra naujinimų…'):
      !latest?tr('Couldn’t check for updates','Nepavyko patikrinti naujinimų'):
      available?tr('Update available · ','Yra naujinys · ')+latest:
      tr('Oddword is up to date','Naudojate naujausią versiją');
    dialog.querySelector('.installed').textContent=tr('Installed on this TV · ','Šiame TV įdiegta · ')+current;
    dialog.querySelector('.checkNote').textContent=!busy && !latest?
      tr('Check your internet connection and try again later. You can keep playing on Wi-Fi.',
         'Patikrinkite interneto ryšį ir bandykite vėliau. Galite žaisti toliau per „Wi-Fi“.'):
      tr('If a new version isn’t listed yet, check Apps2Samsung again later.',
         'Jei naujos versijos dar nėra sąraše, patikrinkite „Apps2Samsung“ vėliau.');
    dialog.querySelector('#checkAgain').setAttribute('aria-disabled',String(busy));
  }
  function schedule(){
    clearTimeout(timer);
    if(!document.hidden)timer=setTimeout(()=>check(),Math.max(0,nextCheck-Date.now()));
  }
  async function check(manual=false){
    if(busy||document.hidden)return;
    if(!manual && Date.now()<nextCheck)return schedule();
    busy=true;
    paint();
    try{
      const data=await tvRoom.latestRelease();
      const tag=data.tag_name;
      if(data.draft!==false || data.prerelease!==false || typeof tag!=='string' || !valid.test(tag) ||
         !data.assets?.some(a=>a.state==='uploaded' && a.name==='Oddword-Samsung-TV-'+tag.slice(1)+'.wgt'))
        throw Error('Missing TV release');
      latest=tag;
      nextCheck=Date.now()+interval;
      try{localStorage.setItem(cacheKey,JSON.stringify({latest,nextCheck}))}catch{}
    }catch{
      latest='';
      nextCheck=Date.now()+10*60*1000;
      try{localStorage.removeItem(cacheKey)}catch{}
    }finally{
      busy=false;
      paint();
      schedule();
    }
  }
  function ready(){
    if(locale!==language){locale=language;if(started)paint()}
    if(started)return;
    started=true;
    try{
      const saved=JSON.parse(localStorage.getItem(cacheKey))||{};
      const remaining=saved.nextCheck-Date.now();
      if(typeof saved.latest==='string' && valid.test(saved.latest) &&
         Number.isFinite(saved.nextCheck) && remaining>0 && remaining<=interval){
        latest=saved.latest;
        nextCheck=saved.nextCheck;
      }
    }catch{}
    document.addEventListener('visibilitychange',schedule);
    if(latest)paint();
    else status.textContent=tr('Checking…','Tikrinama…');
    schedule();
  }
  button.addEventListener('click',()=>{
    if(!state || dialog.open || !$('#reveal').hidden)return;
    const steps=[
      tr('Finish your game before updating.','Prieš atnaujindami baikite žaidimą.'),
      tr('Open Apps2Samsung on your phone or computer and select this TV.',
         'Telefone arba kompiuteryje atidarykite „Apps2Samsung“ ir pasirinkite šį televizorių.'),
      tr('Go to “On the TV”, choose Oddword and select “Update”.',
         'Skiltyje „On the TV“ pasirinkite „Oddword“ ir spauskite „Update“.')
    ];
    modal('<h2></h2><p class="installed"></p><ol>'+steps.map(s=>'<li>'+s+'</li>').join('')+
      '</ol><p class="checkNote"></p><button class="learn" id="checkAgain">'+tr('Check again','Tikrinti dar kartą')+
      '</button>'+btn('dismiss',tr('Close','Uždaryti'),'plain'),'tvUpdateDialog');
    dialog.querySelector('#checkAgain').addEventListener('click',()=>check(true));
    paint();
  });
  return {ready};
})();
