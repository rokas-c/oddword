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
  }
  let failures=0,stream,refreshHost;
  function connect(){
    if(stream || !window.EventSource || document.hidden)return;
    stream=new EventSource(endpoint+'/events');
    stream.onmessage=()=>refreshHost();
  }
  function watch(refresh){
    refreshHost=refresh;
    refresh();
    // EventSource reconnects automatically. Continue ordinary polling if
    // this TV does not support streaming or while the service restarts.
    let tick=0;
    setInterval(()=>{
      if(document.hidden)return;
      if(stream?.readyState!==1 || ++tick>=4){tick=0;refresh()}
    },1000);
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden){stream?.close();stream=null}
      else connect();
    });
  }
  window.fetch=async (url,options={})=>{
    if(!['/host/state','/host/action','/credits'].includes(url))throw Error('Unknown TV route');
    const stateRequest=url==='/host/state';
    const ok=!!document.querySelector('.room,.single');
    const qr=document.querySelector('.ticket .qr img');
    const info='?ip='+encodeURIComponent(ip)+'&ready='+(ok&&(!qr||qr.naturalWidth)?'1':'0');
    try{
      const response=await baseFetch(endpoint+url.replace(/^\/host/,'')+(stateRequest?info:''),options);
      if(stateRequest){
        if(!response.ok)throw Error('HTTP '+response.status);
        failures=0;
        if(refreshHost)connect();
      }
      return response;
    }catch(e){
      if(stateRequest&&++failures>2){
        launch();
        status.textContent='Jungiamasi iš naujo…   '+problem;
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
  launch();
  return {ready,exit,launch,watch,latestRelease};
})();
