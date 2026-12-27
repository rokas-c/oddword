'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const {once}=require('node:events');
const {createRequire}=require('node:module');
const path=require('node:path');

test('TV footer displays the installed widget version',()=>{
  const {version}=require('./package.json');
  const build=file=>fs.readFileSync(path.join(__dirname,'build',file),'utf8');
  assert.equal(build('config.xml').match(/<widget\b[^>]*\bversion="([^"]+)"/)[1],version);
  assert.ok(build('index.html').includes('<span id="tvVersion">v'+version+'</span>'));
});

test('packaged TV service handles a private game and reconnects players',async t=>{
  // Run the packaged code on an ephemeral loopback port to avoid touching a live room.
  const filename=path.join(__dirname,'build/service/index.js');
  const nativeRequire=createRequire(filename);
  let listener;
  function localRequire(id){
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
  const before=await view(seats[0]);
  const setting=await post(null,'clueRounds',{clueRounds:2});
  const {view:updated}=await setting.json();
  assert.equal(updated.clueRounds,2);
  assert.deepEqual(updated,await view());
  assert.equal((await post(null,'start')).status,200);
  assert.equal((await view()).word,undefined);
  assert.equal((await view(seats[0])).me,before.me);
  assert.equal((await post(seats[2],'reject')).status,400);
  let pictures=0;
  for(const cookie of seats){
    const player=await view(cookie);
    const photo=await fetch(url+'/card',{headers:{cookie}});
    assert.equal(photo.status,player.word?200:404);
    pictures+=Number(photo.ok);
    assert.equal((await post(cookie,'accept')).status,200);
  }
  assert.equal(pictures,2);
  assert.equal((await view()).phase,'clues');
});
