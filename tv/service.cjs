// The TV web service owns all private game state. Only the local widget
// can make host requests. Phones get the same per-seat views as on desktop.
const {randomUUID}=require('./compat.cjs');
const http=require('http'), fs=require('fs'), os=require('os'), path=require('path');
const Game=require('../lib/game.cjs');
const feedback=require('../lib/feedback.cjs');
const feedbackOrigin=require('../lib/feedback-origin.json');
const root=typeof __dirname==='string'?path.resolve(__dirname,'..'):'/opt/usr/apps/OddwordTV1/res/wgt';
const port=3220;
// Tizen's private app data directory is outside the read-only widget.
const inbox=/\/res\/wgt$/.test(root) || !os.homedir
  ?path.join(root,'..','..','data','feedback'):path.join(os.homedir(),'.oddword-feedback');
const collect=feedback.collector(inbox);
function feedbackLink(){return feedback.destination(link(),feedbackOrigin)}
const mime={html:'text/html',css:'text/css',js:'text/javascript',svg:'image/svg+xml',woff2:'font/woff2',mp4:'video/mp4',jpg:'image/jpeg',webp:'image/webp',png:'image/png',json:'application/json'};
const publicFiles=PUBLIC_FILES;
let game,server,watch,lastHost,ip,svg,rendered;
// One stream per seat. Only a change signal travels here, never a private view.
const listeners=new Map();
let notice,hostDirty=false;
function notify(fromPhone){
  if(!listeners.size)return;
  if(fromPhone)hostDirty=true;
  if(notice)return;
  notice=setTimeout(()=>{
    notice=null;
    listeners.forEach((res,key)=>{
      if(key==='host' && !hostDirty)return;
      if(key!=='host' && !game.players.some(p=>p.token===key)){
        listeners.delete(key);
        res.end('data: changed\n\n');
      }else res.write('data: changed\n\n');
    });
    hostDirty=false;
  },30);
}
function isLAN(s){
  return /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(s) && /^\d{1,3}(\.\d{1,3}){3}$/.test(s) && s.split('.').every(x=>Number(x)<256);
}
function getIP(){
  try{
    const network=os.networkInterfaces();
    for(const iface of Object.keys(network)){
      const addr=network[iface].find(a=>!a.internal && isLAN(a.address));
      if(addr)return addr.address;
    }
  }catch(e){}
  return '127.0.0.1';
}
function link(){return 'http://'+ip+':'+port}
function serve(req,res){
  const local=req.socket.remoteAddress==='127.0.0.1' && req.headers.host==='127.0.0.1:'+port;
  const url=req.url.split('?')[0];
  const host=local && url.indexOf('/host/'+WIDGET_KEY+'/')===0;
  const route=host?url.slice(6+WIDGET_KEY.length):url;
  const token=(req.headers.cookie||'').match(/(?:^|; *)oddword=([a-f0-9-]{36})(?:;|$)/);
  const seat=token?token[1]:null;
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  const send=(code,type,data)=>{res.writeHead(code,{'Content-Type':type});res.end(data)};
  const json=(obj,code)=>send(code||200,'application/json',JSON.stringify(obj));
  const fail=()=>json({error:'Not found'},404);
  const asset=(name,valid)=>fs.readFile(path.join(root,name),(err,bytes)=>{
    if(err || (valid && !valid()))return fail();
    send(200,mime[name.split('.').pop()],bytes);
  });
  if(!local && req.headers.host!==ip+':'+port)return json({},403);
  if(host){
    res.setHeader('Access-Control-Allow-Origin','*');
    res.setHeader('Access-Control-Allow-Methods','GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers','Content-Type');
    res.setHeader('Access-Control-Allow-Private-Network','true');
    res.setHeader('Access-Control-Max-Age','600');
    if(req.method==='OPTIONS')return send(204,'text/plain','');
  }
  if(!host && route==='/feedback' && !feedbackOrigin){
    if(req.method==='GET')return asset('public/feedback.html');
    if(req.method==='POST')return collect(req,json,'http://'+req.headers.host,req.socket.remoteAddress);
  }
  if(req.method==='GET'){
    if(route==='/health')return json({app:'Oddword',host:!!lastHost&&Date.now()-lastHost<7000,rendered:!!rendered,live:listeners.has('host')});
    if(route==='/events' && (host || (seat && game.players.some(p=>p.token===seat)))){
      const key=host?'host':seat;
      // A second tab uses polling instead of displacing the first stream.
      if(listeners.has(key))return send(204,'text/plain','');
      listeners.set(key,res);
      const cleanup=()=>{if(listeners.get(key)===res)listeners.delete(key)};
      res.on('close',cleanup);
      res.on('error',cleanup);
      res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store'});
      res.write('retry: 2000\ndata: connected\n\n');
      return;
    }
    if(host && route==='/qr/0'){
      if(!svg)svg=feedback.code(link());
      return send(200,'image/svg+xml',svg);
    }
    if(host && route==='/feedback/0')return send(200,'image/svg+xml',feedback.code(feedbackLink()));
    if(!seat&&!host&&['/','/play','/state'].includes(route))
      res.setHeader('Set-Cookie','oddword='+randomUUID()+'; HttpOnly; SameSite=Lax; Path=/; Max-Age=86400');
    if(route==='/state'){
      if(host && !lastHost && game.phase==='lobby' && /[?&]lang=lt(&|$)/.test(req.url))game.wordLang='lt';
      const state=game.view(seat,host);
      if(state.me)state.live=true;
      if(host){
        lastHost=Date.now();
        const match=/[?&]ip=([0-9.]+)(&|$)/.exec(req.url);
        if(match && isLAN(match[1]) && match[1]!==ip){ip=match[1];svg=null}
        rendered=req.url.indexOf('ready=1')!==-1;
        state.urls=[link()];
        state.feedbackUrls=[feedbackLink()];
      }
      return json(state);
    }
    if(route.indexOf('/card/')===0){
      const id=route.slice(6),file=game.cardFile(seat,id);
      if(!file)return fail();
      return asset('pictures/'+file,()=>game && game.cardFile(seat,id)===file);
    }
    if(route==='/credits')return asset('pictures/credits.json');
    if(route.indexOf('/avatar/')===0){
      const p=game.players.find(p=>p.photoId&&p.photoId===route.slice(8));
      if(!p||(!host&&!game.players.some(s=>s.token===seat)))return fail();
      if(host)res.setHeader('Cache-Control','private, max-age=3600, immutable');
      return send(200,'image/jpeg',p.photo);
    }
    if(!host&&['/','/play'].includes(route))return asset('public/index.html');
    if(!host&&route!=='/feedback.html'&&publicFiles.includes(route.slice(1)))return asset('public/'+route.slice(1));
  }
  if(req.method==='POST' && route==='/action'){
    if((!host && (!seat||req.headers.origin!=='http://'+req.headers.host))||req.headers['content-type']!=='application/json')return json({},403);
    let data='';
    req.setEncoding('utf8');
    req.on('data',chunk=>{if(data.length<=34816)data+=chunk});
    req.on('end',()=>{
      if(data.length>34816)return json({},413);
      try{
        const command=JSON.parse(data);
        if(!command || typeof command.action!=='string')throw new Error('Invalid input.');
        if(data.length>2048 && !['avatar','join'].includes(command.action))return json({},413);
        if(host && command.action==='closeRoom'){
          json({ok:true});stop();return;
        }
        if(['devOn','addBots'].includes(command.action))return json({},403);
        const result=game.act(seat,host,command);
        if(command.action!=='returnCode' &&
           !(command.action==='accept' && game.phase==='confirm'))notify(!host);
        const reply=Object.assign({ok:true},result);
        // Let the local widget apply the confirmed setting in one round trip.
        // Phone responses never include the host view.
        if(host && game.phase==='lobby'){
          reply.view=game.view(null,true);
          reply.view.urls=[link()];
          reply.view.feedbackUrls=[feedbackLink()];
        }
        json(reply);
      }catch(e){json({error:e.constructor===Error?e.message:'Invalid input.'},400)}
    });
    req.on('error',()=>{});
    return;
  }
  fail();
}
function stop(){
  clearInterval(watch);
  clearTimeout(notice);
  notice=null;
  hostDirty=false;
  listeners.forEach(res=>res.end());
  listeners.clear();
  if(server)server.close();
  server=null;
  game=null;
}
function start(){
  if(server)return;
  ip=getIP();svg=null;rendered=false;lastHost=0;
  game=new Game();
  const born=Date.now();
  server=http.createServer((req,res)=>{
    try{serve(req,res)}catch(e){if(!res.headersSent)res.writeHead(500);res.end()}
  });
  server.on('error',()=>{clearInterval(watch);server=null});
  server.listen(port,'0.0.0.0');
  // A crash or force-quit should not leave a room listening indefinitely.
  watch=setInterval(()=>{
    if(Date.now()-(lastHost||born)>120000)return stop();
    listeners.forEach(res=>res.write(': ping\n\n'));
  },5000);
}
module.exports.onStart=start;
module.exports.onRequest=start;
module.exports.onExit=module.exports.onStop=stop;
start();
