'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const {once}=require('node:events');
const {createRequire}=require('node:module');
const path=require('node:path');
const vm=require('node:vm');

test('TV footer displays the installed widget version',()=>{
  const {version}=require('./package.json');
  const build=file=>fs.readFileSync(path.join(__dirname,'build',file),'utf8');
  assert.equal(build('config.xml').match(/<widget\b[^>]*\bversion="([^"]+)"/)[1],version);
  assert.ok(build('index.html').includes('<span id="tvVersion">v'+version+'</span>'));
});

test('TV package requests only the three reviewed public privileges',()=>{
  const xml=fs.readFileSync(path.join(__dirname,'build/config.xml'),'utf8');
  assert.deepEqual([...xml.matchAll(/<tizen:privilege name="([^"]+)"/g)].map(m=>m[1]).sort(),[
    'http://developer.samsung.com/privilege/network.public',
    'http://tizen.org/privilege/application.launch',
    'http://tizen.org/privilege/internet'
  ]);
  assert.match(xml,/<tizen:service id="OddwordTV1.Room"/);
});

test('TV checks for stable WGT updates without blocking startup or confusing errors with current',async()=>{
  const source=fs.readFileSync(path.join(__dirname,'updates.js'),'utf8');
  const button={dataset:{},addEventListener(){}},status={};
  const cache=new Map();
  let request,delay,run,calls=0;
  const load=()=>vm.runInNewContext(source+'\ntvUpdates.ready();',{
    $:id=>({'#tvUpdates':button,'#tvStatus':status,'#tvVersion':{textContent:'v1.9.9'}}[id]),
    language:'en',dialog:{open:false},document:{hidden:false,addEventListener(){}},
    localStorage:{getItem:k=>cache.get(k),setItem:(k,v)=>cache.set(k,v),removeItem:k=>cache.delete(k)},
    setTimeout(fn,ms){run=fn;delay=ms},clearTimeout(){},
    tvRoom:{latestRelease(){calls++;return request()}}
  });
  const release=v=>({tag_name:'v'+v,draft:false,prerelease:false,
    assets:[{name:'Oddword-Samsung-TV-'+v+'.wgt',state:'uploaded'}]});
  async function check(data,expected){
    cache.clear();
    request=()=>data;
    load();
    assert.equal(delay,0);
    await run();
    assert.equal(button.dataset.status,expected);
  }
  await check(release('1.10.0'),'available');
  assert.equal(calls,1);
  assert.match(status.textContent,/v1\.10\.0/);
  load();
  assert.ok(delay>7100000 && delay<=7200000);
  assert.equal(calls,1);
  await check(release('1.9.9'),'current');
  await check(release('1.9.8'),'current');
  await check({...release('2.0.0'),prerelease:true},'unknown');
  await check({...release('2.0.0'),draft:true},'unknown');
  await check({...release('2.0.0'),assets:[{name:'Mac.zip',state:'uploaded'}]},'unknown');
  await check({...release('2.0.0'),tag_name:'v2.0.1'},'unknown');
  await check({...release('2.0.0'),tag_name:'v2.0.0-beta'},'unknown');
  request=()=>{throw Error('offline')};
  load();
  await run();
  assert.equal(button.dataset.status,'unknown');
  assert.ok(delay>590000 && delay<=600000);
});

test('packaged TV service handles a private game and reconnects players',async t=>{
  // Run the packaged code on an ephemeral loopback port to avoid touching a live room.
  const filename=path.join(__dirname,'build/service/index.js');
  const nativeRequire=createRequire(filename);
  let listener;
  function localRequire(id){
    if(id==='os')return {...require('node:os'),homedir:()=>home};
    if(id!=='http')return nativeRequire(id);
    return {createServer(handler){
      listener=http.createServer((req,res)=>{
        req.headers.host='127.0.0.1:3220';
        handler(req,res);
      });
      const listen=listener.listen.bind(listener);
      listener.listen=()=>listen(0,'127.0.0.1');
      return listener;
    }};
  }
  const home=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'oddword-tv-'));
  t.after(()=>fs.rmSync(home,{force:true,recursive:true}));
  const svc={exports:{}};
  const source=fs.readFileSync(filename,'utf8');
  new Function('module','exports','require','__dirname',source)(svc,svc.exports,localRequire,path.dirname(filename));
  t.after(()=>svc.exports.onStop());
  await once(listener,'listening');
  const url='http://127.0.0.1:'+listener.address().port;
  const host=/\/host\/[0-9a-f]{48}/.exec(fs.readFileSync(path.join(__dirname,'build/boot.js'),'utf8'))[0];
  const view=async cookie=>(await fetch(url+(cookie?'':host)+'/state',{headers:{cookie:cookie||''}})).json();
  const post=async(cookie,action,fields={})=>fetch(url+(cookie?'':host)+'/action',{
    method:'POST',headers:{origin:'http://127.0.0.1:3220','content-type':'application/json',cookie:cookie||''},
    body:JSON.stringify({action,revision:(await view()).revision,...fields})
  });
  assert.equal((await fetch(url+'/host/state')).status,404);
  assert.equal((await fetch(url+'/events')).status,404);
  const stream=await fetch(url+host+'/events',{signal:AbortSignal.timeout(4000)});
  assert.equal(stream.headers.get('content-type'),'text/event-stream');
  const reader=stream.body.getReader();
  t.after(()=>reader.cancel());
  const read=async()=>new TextDecoder().decode((await reader.read()).value);
  assert.match(await read(),/data: connected/);
  assert.equal((await fetch(url+'/service/index.js')).status,404);
  assert.equal((await fetch(url+'/pictures/1.jpg')).status,404);
  assert.match(await (await fetch(url+host+'/qr/0')).text(),/<svg/);
  const seats=[];
  for(const name of ['Ieva','Žilvinas','Rokas']){
    const page=await fetch(url+'/');
    const cookie=page.headers.get('set-cookie').split(';')[0];
    assert.match(await page.text(),/Oddword/);
    const avatar=fs.readFileSync(path.join(__dirname,'../test/fixtures/webkit-solid.jpg'),'base64');
    const join=await post(cookie,'join',{name,avatar});
    assert.equal(join.status,200);
    assert.equal((await join.json()).view,undefined);
    seats.push(cookie);
    if(seats.length===1){
      assert.equal(await read(),'data: changed\n\n');
      await reader.cancel();
    }
  }
  assert.equal((await view()).wordLang,'en');
  await post(null,'pack',{pack:['Animals']});
  assert.ok((await view()).feedbackUrls[0].endsWith('/feedback'));
  assert.equal((await fetch(url+host+'/feedback/0')).status,200);
  assert.equal((await fetch(url+'/feedback/0')).status,404);
  assert.equal((await view(seats[0])).feedbackUrls,undefined);
  if(!require('../lib/feedback-origin.json')){
    assert.equal((await fetch(url+'/feedback')).status,200);
    const submission=await fetch(url+'/feedback',{method:'POST',
      headers:{origin:'http://127.0.0.1:3220','content-type':'application/json'},
      body:JSON.stringify({type:'bug',message:'Test from a TV room'})});
    assert.equal(submission.status,201);
    assert.equal(fs.readdirSync(path.join(home,'.oddword-feedback')).length,1);
  }
  const before=await view(seats[0]);
  assert.equal(before.live,true);
  assert.equal((await view()).live,undefined);
  const phone=await fetch(url+'/events',{headers:{cookie:seats[0]},signal:AbortSignal.timeout(4000)});
  const phoneReader=phone.body.getReader();
  t.after(()=>phoneReader.cancel());
  const message=async()=>new TextDecoder().decode((await phoneReader.read()).value);
  assert.equal(await message(),'retry: 2000\ndata: connected\n\n');
  assert.equal((await fetch(url+'/events',{headers:{cookie:seats[0]}})).status,204);
  const setting=await post(null,'clueRounds',{clueRounds:2});
  const {view:updated}=await setting.json();
  assert.equal(updated.clueRounds,2);
  assert.equal(await message(),'data: changed\n\n');
  await phoneReader.cancel();
  assert.deepEqual(updated,await view());
  assert.equal((await post(null,'start')).status,200);
  assert.equal((await view()).word,undefined);
  assert.equal((await view(seats[0])).me,before.me);
  assert.equal((await post(seats[2],'reject')).status,400);
  const firstDeal=await Promise.all(seats.map(cookie=>view(cookie)));
  assert.equal((await post(null,'reject')).status,200);
  for(const [i,seat] of firstDeal.entries()){
    if(!seat.cardId)continue;
    assert.equal((await fetch(url+'/card/'+seat.cardId,{headers:{cookie:seats[i]}})).status,404);
    assert.equal((await fetch(url+'/card',{headers:{cookie:seats[i]}})).status,404);
  }
  let pictures=0;
  for(const cookie of seats){
    const player=await view(cookie);
    const photo=await fetch(url+'/card/'+player.cardId,{headers:{cookie}});
    assert.equal(photo.status,player.word?200:404);
    pictures+=Number(photo.ok);
    assert.equal((await post(cookie,'accept')).status,200);
  }
  assert.equal(pictures,2);
  assert.equal((await view()).phase,'clues');
});
