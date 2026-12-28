'use strict';
// Run as the collecting OS user. No credentials or admin endpoints in the app.
const fs=require('node:fs'),path=require('node:path');
const dir=process.env.ODDWORD_INBOX||path.join(require('node:os').homedir(),'.oddword-feedback');
const [command='list',id]=process.argv.slice(2);
if(command==='list'){
  const files=fs.existsSync(dir)?fs.readdirSync(dir).sort():[];
  for(const name of files){
    if(!/^[a-f0-9-]{36}(\.done)?\.json$/.test(name))continue;
    const record=JSON.parse(fs.readFileSync(path.join(dir,name),'utf8'));
    console.log(JSON.stringify({id:name.slice(0,36),resolved:name.includes('.done.'),...record}));
  }
}else if(['resolve','delete'].includes(command) && /^[a-f0-9-]{36}$/.test(id)){
  const open=path.join(dir,id+'.json'),done=path.join(dir,id+'.done.json');
  if(command==='resolve')fs.renameSync(open,done);
  else fs.unlinkSync(fs.existsSync(open)?open:done);
}else throw Error('Use list, resolve <id> or delete <id>.');
