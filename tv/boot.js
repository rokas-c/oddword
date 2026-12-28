'use strict';
// A separate local service handles players while the host screen stays in
// the signed widget. Never send the widget's control URL to a phone.
const tvRoom=(()=>{
  const endpoint='WIDGET_ENDPOINT';
  const baseFetch=window.fetch.bind(window);
  // Keep the game fetch wrapper local. Only this fixed, anonymous request
  // leaves the TV, with no widget URL, room data or account credentials.
  async function latestRelease(){
    const r=await baseFetch('https://api.github.com/repos/rokas-c/oddword/releases/latest',{
      credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',
      signal:AbortSignal.timeout(6000)
    });
    if(!r.ok)throw Error('Release check failed');
    return r.json();
  }
  const splash=document.getElementById('boot');
  const status=document.getElementById('bootStatus');
  let lastStart=0,ip='',problem='',lastFrame=0;
  const preference='oddword.tv.language';
  let preferred='en';
  try{if(localStorage.getItem(preference)==='lt')preferred='lt'}catch{}
  function remember(lang){
    if(lang===preferred || !['en','lt'].includes(lang))return;
    preferred=lang;
    try{localStorage.setItem(preference,lang)}catch{}
  }
  function detectNetwork(){
    try {ip=webapis.network.getIp()||''}catch{}
  }
  function launch(){
    detectNetwork();
    if(!window.tizen||Date.now()-lastStart<6000)return;
    lastStart=Date.now();
    const id=tizen.application.getCurrentApplication().appInfo.id.split('.')[0]+'.Room';
    function failed(e){problem=e.name||'Service error';}
    function fallback(){
      try{tizen.application.launch(id,()=>{},failed)}catch(e){failed(e)}
    }
    try{
      const op=new tizen.ApplicationControl('http://tizen.org/appcontrol/operation/service');
      tizen.application.launchAppControl(op,id,()=>{},fallback);
    }catch{fallback()}
  }
  function ready(){
    lastFrame=Date.now();
    splash.hidden=true;
    remember(language);
  }
  let failures=0;
  window.tvRoomEvents=endpoint+'/events';
  window.fetch=async (url,options={})=>{
    if(!['/host/state','/host/action','/credits'].includes(url))throw Error('Unknown TV route');
    const stateRequest=url==='/host/state';
    const ok=!!document.querySelector('.room,.single');
    const qr=document.querySelector('.ticket .qr img');
    const info='?lang='+preferred+'&ip='+encodeURIComponent(ip)+'&ready='+(ok&&(!qr||qr.naturalWidth)?'1':'0');
    try{
      const response=await baseFetch(endpoint+url.replace(/^\/host/,'')+(stateRequest?info:''),options);
      if(stateRequest){
        if(!response.ok)throw Error('HTTP '+response.status);
        failures=0;
      }
      return response;
    }catch(e){
      if(stateRequest&&++failures>2){
        launch();
        status.textContent=(preferred==='lt'?'Jungiamasi iš naujo…   ':'Reconnecting…   ')+problem;
      }
      throw e;
    }
  };
  function exit(){
    const close=()=>{try{tizen.application.getCurrentApplication().exit()}catch{window.close()}};
    setTimeout(close,1000);
    baseFetch(endpoint+'/action',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"action":"closeRoom"}'})
      .then(close,close);
  }
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){detectNetwork();if(!lastFrame)launch()}});
  if(preferred==='lt')status.textContent='Kuriamas kambarys…';
  launch();
  return {ready,exit,launch,latestRelease};
})();
