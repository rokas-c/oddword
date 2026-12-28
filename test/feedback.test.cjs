'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http'),path=require('node:path'),fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const {once}=require('node:events');
const {collector,destination}=require('../lib/feedback.cjs');

test('An optional central feedback QR only points to the configured HTTPS host',()=>{
  assert.equal(destination('http://game:3220',''),'http://game:3220/feedback');
  assert.equal(destination('http://game:3220','https://oddword.example'),'https://oddword.example/feedback');
  for(const origin of ['http://example.org','https://a.example/host','https://a.example@b.example'])
    assert.throws(()=>destination('',origin));
});

test('Private feedback, rejection, limits and file-only owner management',async t=>{
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'oddword-'));
  const save=collector(dir);
  const server=http.createServer((req,res)=>save(req,(data,code)=>{
    res.writeHead(code);res.end(JSON.stringify(data));
  },'https://oddword.example',req.headers['x-real-ip']));
  t.after(()=>{server.close();fs.rmSync(dir,{recursive:true,force:true})});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  async function send(data,ip='a',origin='https://oddword.example'){
    const r=await fetch('http://127.0.0.1:'+server.address().port,{
      method:'POST',headers:{origin,'content-type':'application/json','x-real-ip':ip},body:JSON.stringify(data)
    });
    await r.json();
    return r.status;
  }
  const report={type:'bug',message:'A sample message'};
  assert.equal(await send(report,'a','https://wrong.example'),403);
  assert.equal(await send({...report,website:'spam'}),400);
  assert.equal(await send({...report,type:'invalid'}),400);
  assert.equal(await send({...report,message:'X'.repeat(1201)}),400);
  assert.equal(await send({...report,message:'X'.repeat(9000)}),413);
  assert.equal(fs.readdirSync(dir).length,0);
  for(const type of ['bug','general','feature','category'])
    assert.equal(await send({type,message:'Send '+type},'b'),201);
  assert.equal(await send(report,'b'),429);
  assert.equal(await send({...report,message:'send   BUG'},'c'),409);
  const run=(...args)=>execFileSync(process.execPath,[path.join(__dirname,'../feedback.cjs'),...args],
    {env:{...process.env,ODDWORD_INBOX:dir},encoding:'utf8'});
  const list=()=>run('list').trim().split('\n').map(line=>JSON.parse(line));
  assert.equal(list().length,4);
  const {id}=list()[0];
  if(process.platform!=='win32')assert.equal(fs.statSync(path.join(dir,id+'.json')).mode&0o777,0o600);
  run('resolve',id);
  assert.equal(list().find(x=>x.id===id).resolved,true);
  run('delete',id);
  assert.equal(list().length,3);
});
