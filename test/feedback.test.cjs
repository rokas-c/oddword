'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
const {randomUUID}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const feedback=require('../lib/feedback.cjs');

test('Feedback QR encodes only the public Oddword respondent URL',()=>{
  assert.equal(feedback.url,'https://tally.so/r/EqLq1A');
  assert.equal(feedback.svg,feedback.code(feedback.url));
  assert.notEqual(feedback.svg,feedback.code('http://127.0.0.1:3220'));
});

test('The retired feedback-only command cannot accidentally serve a game',()=>{
  assert.throws(()=>execFileSync(process.execPath,[path.join(__dirname,'../server.cjs'),'--feedback-only'],
    {timeout:3000,stdio:'pipe'}),/Local feedback collection was retired/);
});

test('Previous desktop reports remain manageable offline',t=>{
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'oddword-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const id=randomUUID();
  const report={time:new Date().toISOString(),type:'bug',message:'An older message'};
  fs.writeFileSync(path.join(dir,id+'.json'),JSON.stringify(report));
  const run=(...args)=>execFileSync(process.execPath,[path.join(__dirname,'../feedback.cjs'),...args],
    {env:{...process.env,ODDWORD_INBOX:dir},encoding:'utf8'});
  assert.deepEqual(JSON.parse(run('list')),{id,resolved:false,...report});
  run('resolve',id);
  assert.equal(JSON.parse(run('list')).resolved,true);
  run('delete',id);
  assert.equal(run('list'),'');
});
