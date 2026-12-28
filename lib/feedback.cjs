'use strict';
const fs=require('fs'),path=require('path');
const {randomUUID}=require('node:crypto');
const qr=require('./qrcode.cjs');

function destination(base,publicOrigin){
  if(publicOrigin && !/^https:\/\/[a-z0-9.-]+(:\d{1,5})?$/i.test(publicOrigin))
    throw Error('Expected an HTTPS feedback origin with no path.');
  return (publicOrigin||base)+'/feedback';
}
function code(url){
  const q=qr(0,'M');
  q.addData(url);
  q.make();
  return q.createSvgTag({cellSize:10,margin:40,scalable:true});
}

// Never expose an inbox over HTTP. The owner manages files locally.
function collector(directory){
  let recent=[];
  return function submit(req,json,origin,address){
    if(req.headers.origin!==origin || req.headers['content-type']!=='application/json')
      return json({},403);
    if(Number(req.headers['content-length'])>8192)return json({},413);
    const now=Date.now();
    recent=recent.filter(item=>now-item.at<600000);
    if(recent.length>=80 || recent.filter(item=>item.address===address).length>=4)
      return json({},429);
    const entry={address,at:now};
    recent.push(entry);
    let data='';
    req.setEncoding('utf8');
    req.on('error',()=>{});
    req.on('data',chunk=>{if(data.length<=8192)data+=chunk});
    req.on('end',()=>{
      if(data.length>8192)return json({},413);
      let body;
      try{body=JSON.parse(data)}catch{return json({},400)}
      if(!body || body.website || !['bug','feature','category','general'].includes(body.type) ||
         typeof body.message!=='string')return json({},400);
      const message=body.message.trim();
      if(message.length<5 || message.length>1200 || /[\u0000-\u0008\u000b-\u001f\u007f]/.test(message))
        return json({},400);
      const key=message.toLowerCase().replace(/\s+/g,' ');
      if(recent.some(item=>item.key===key))return json({},409);
      try{
        if(!fs.existsSync(directory))fs.mkdirSync(directory,0o700);
        if(fs.readdirSync(directory).length>=1000)return json({},503);
        const file=path.join(directory,randomUUID()+'.json');
        fs.writeFileSync(file,JSON.stringify({time:new Date().toISOString(),type:body.type,message}),
          {mode:0o600,flag:'wx'});
        entry.key=key;
        json({ok:true},201);
      }catch{json({},503)}
    });
  };
}
module.exports={collector,code,destination};
