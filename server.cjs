const http = require('node:http');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const {randomUUID} = require('node:crypto');
const feedback = require('./lib/feedback.cjs');
const feedbackOrigin=process.env.ODDWORD_FEEDBACK_ORIGIN||require('./lib/feedback-origin.json');
const feedbackOnly=process.argv.includes('--feedback-only');
if (feedbackOnly && !feedbackOrigin) throw Error('Set ODDWORD_FEEDBACK_ORIGIN first.');
const collect=feedback.collector(process.env.ODDWORD_INBOX||path.join(os.homedir(),'.oddword-feedback'));
const Game = require('./lib/game.cjs');

const game = new Game();
const embedded = require.main !== module;
const desktop = embedded || process.argv.includes('--desktop');
if (desktop) {
  game.wordLang='lt';
  // If the app disappears, the inherited control pipe closes with it.
  if (!embedded) process.stdin.on('end',()=>process.exit(0));
  if (!embedded) process.stdin.resume();
}
const credits = require('./lib/pictures/credits.json');
// Keep a single timer per room, regardless of how many host tabs are open.
let botTimer, scheduledRevision;
function scheduleBot() {
  const pending = !game.paused && game.pendingBot();
  if (pending && botTimer && scheduledRevision===game.revision) return;
  clearTimeout(botTimer);
  botTimer = null;
  if (!pending) return;
  scheduledRevision = game.revision;
  const delay = game.phase==='guess' ? 8500 : game.phase==='vote' ? 950 : 1800;
  botTimer = setTimeout(()=>{
    botTimer = null;
    if (!game.paused && scheduledRevision===game.revision && game.pendingBot()) game.stepBot();
    scheduleBot();
  }, delay);
}
const port = embedded ? 3220 : Number(process.env.ODDWORD_PORT || 3220);
const hostUrl = 'http://127.0.0.1:' + port + '/host';
const addresses = Object.entries(os.networkInterfaces())
  .flatMap(([name, list]) => list.filter(x=>x.family==='IPv4' && !x.internal)
    .map(x=>({ip:x.address, score:(/virtual|vpn|docker|wsl|tailscale|vmware/i.test(name)?0:4)
       + (/^192\.168\./.test(x.address)?2:/^(10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(x.address)?1:0)})))
  .sort((a,b)=>b.score-a.score).map(x=>x.ip);
const urls = (addresses.length ? addresses : ['127.0.0.1']).map(ip=>'http://'+ip+':'+port);
const allowed = new Set(['localhost', '127.0.0.1',...addresses].map(ip=>ip+':'+port));
const types = {'.mp4':'video/mp4','.css':'text/css','.js':'text/javascript','.html':'text/html','.svg':'image/svg+xml','.woff2':'font/woff2'};
const assets = new Map(fs.readdirSync(path.join(__dirname,'public')).filter(f=>types[path.extname(f)])
  .map(f=>['/'+f,[types[path.extname(f)],fs.readFileSync(path.join(__dirname,'public',f))]]));
const qrSvg=feedback.code;
const forms=urls.map(url=>feedback.destination(url,feedbackOrigin));
const codes = urls.map(qrSvg);
const demoCode = qrSvg('ODDWORD DEMO');

const server = http.createServer(async (req, res) => {
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  res.setHeader('X-Content-Type-Options','nosniff');
  const send = (code,type,data) => {
    res.writeHead(code,{'Content-Type':type});
    res.end(data);
  };
  const json = (obj,status=200) => send(status,'application/json',JSON.stringify(obj));
  const url = req.url.split('?')[0];
  const formAsset=['/feedback','/feedback.css','/feedback.js'].includes(url);
  if(feedbackOnly && !formAsset)return json({},404);
  if(!feedbackOnly && !allowed.has(req.headers.host)) return json({error:'Invalid address.'},403);
  const local = req.socket.remoteAddress === '127.0.0.1' &&
    ['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host);
  if(formAsset && (!feedbackOrigin||feedbackOnly)){
    if(req.method==='GET')return send(200,...assets.get(url==='/feedback'?'/feedback.html':url));
    if(url==='/feedback' && req.method==='POST')return collect(req,json,
      feedbackOnly?feedbackOrigin:'http://'+req.headers.host,
      feedbackOnly?req.headers['x-real-ip']||req.socket.remoteAddress:req.socket.remoteAddress);
    return json({},405);
  }
  if(formAsset || url==='/feedback.html')return json({},404);
  const host = url.startsWith('/host');
  if (host && !local) return json({error:'Open this page on the computer running Oddword.'},403);
  const token = (req.headers.cookie || '').match(/(?:^|; *)oddword=([0-9a-f-]{36})(?:;|$)/)?.[1];
  if (req.method === 'GET') {
    if (!host && !token && url==='/state')
      res.setHeader('Set-Cookie','oddword='+randomUUID()+'; HttpOnly; SameSite=Lax; Path=/; Max-Age=86400');
    if (url === '/host' || url === '/' || url === '/play') {
      if (!token && !host) res.setHeader('Set-Cookie','oddword='+randomUUID()+'; HttpOnly; SameSite=Lax; Path=/; Max-Age=86400');
      return send(200,...assets.get('/index.html'));
    }
    // Mobile video players may probe the silent wake fallback with a byte range.
    if (url==='/awake.mp4' && req.headers.range) {
      const [type,video]=assets.get(url);
      const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
      const start=Number(range?.[1]), end=Math.min(Number(range?.[2] || video.length-1),video.length-1);
      if (!range || start>end) return send(416,type,'');
      res.setHeader('Accept-Ranges','bytes');
      res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+video.length);
      return send(206,type,video.subarray(start,end+1));
    }
    if (assets.has(url) && url!=='/index.html') return send(200,...assets.get(url));
    if (url.startsWith('/card/')) {
      const id=url.slice(6);
      const file=game.cardFile(token,id);
      if (!file) return json({error:'Not found'},404);
      const mime={jpg:'image/jpeg',png:'image/png',webp:'image/webp'}[file.split('.').pop()];
      return fs.readFile(path.join(__dirname,'lib/pictures',file),(error,buffer)=>{
        if (error || game.cardFile(token,id)!==file) return json({error:'Not found'},404);
        send(200,mime,buffer);
      });
    }
    if (url==='/credits') return json(credits);
    if (url.startsWith('/avatar/')) {
      const player=game.players.find(p=>p.photoId && p.photoId===url.slice(8));
      if (!player || (!local && !game.players.some(p=>p.token===token))) return json({error:'Not found'},404);
      res.setHeader('Cache-Control','private, max-age=3600, immutable');
      return send(200,'image/jpeg',player.photo);
    }
    if (host && /^\/host\/feedback\/\d+$/.test(url)) {
      const target=forms[Number(url.split('/').pop())];
      return target?send(200,'image/svg+xml',qrSvg(target)):json({},404);
    }
    if (host && url==='/host/demo.svg') return send(200,'image/svg+xml',demoCode);
    if (host && /^\/host\/qr\/\d+$/.test(url)) {
      const code = codes[Number(url.split('/').pop())];
      if (code) return send(200, 'image/svg+xml',code);
    }
    if (url === '/state' || url === '/host/state') {
      const state = game.view(token,host);
      if (host) {state.urls=urls;state.feedbackUrls=forms;}
      return json(state);
    }
  }
  if (req.method === 'POST' && (url === '/action' || url === '/host/action')) {
    if (req.headers.origin !== 'http://'+req.headers.host || req.headers['content-type'] !== 'application/json')
      return json({error:'Invalid request.'},403);
    let data = '';
    try {
      req.setEncoding('utf8');
      for await (const chunk of req) {
        data += chunk;
        if (data.length > 34816) return json({error:'Request too large.'},413);
      }
      if (!host && !token) return json({error:'Enable cookies and refresh to join.'},400);
      const request = JSON.parse(data);
      if (!request || typeof request.action !== 'string') return json({error:'Invalid request.'},400);
      if (data.length>2048 && !['avatar','join'].includes(request.action)) return json({error:'Request too large.'},413);
      const result=game.act(token,host,request);
      scheduleBot();
      return json({ok:true,...result});
    } catch (e) {
      return json({error:e.constructor === Error ? e.message : 'Invalid input.'},400);
    }
  }
  return json({error:'Page not found.'},404);
});

if (embedded) {
  // Electron owns the room lifetime. Wait until our listener is ready.
  module.exports = new Promise((resolve,reject)=>{
    server.once('error',reject);
    server.listen(port,'0.0.0.0',()=>resolve({server,hostUrl,joinUrl:urls[0]}));
  });
} else startStandalone();

function startStandalone() {
  server.on('error', err => {
    if(desktop) process.exit(err.code==='EADDRINUSE'?98:1);
    console.error(err.code==='EADDRINUSE' ? 'Port '+port+' is in use. If Oddword is running, open '+hostUrl : err.message);
    process.exitCode = 1;
  });
  server.listen(port,feedbackOnly?'127.0.0.1':'0.0.0.0',()=>{
    if(feedbackOnly)return console.log('Feedback only on loopback port '+port);
    if(desktop) return console.log(urls[0]);
    console.log('\n  ODDWORD   /   Keep this window open while playing.\n');
    console.log('  Host screen       '+hostUrl);
    console.log('  Join on Wi-Fi     '+urls.join('  or  '));
    console.log('\n  Press Ctrl+C to stop the server.\n');
    if (!process.argv.includes('--open')) return;
    const opener = {
      win32: ['rundll32.exe', 'url.dll,FileProtocolHandler'],
      darwin: ['/usr/bin/open']
    }[process.platform];
    if (!opener) return;
    const [command, ...args] = opener;
    const manual = () => console.log('Open the host screen in your browser at '+hostUrl);
    require('node:child_process').spawn(command,[...args,hostUrl],{windowsHide:true,stdio:'ignore'})
      .once('error',manual).once('exit',code=>{ if (code !== 0) manual(); });
  });
}
