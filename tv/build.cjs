'use strict';
const fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const esbuild=require('esbuild'),babel=require('@babel/core');
const key=require('node:crypto').randomBytes(24).toString('hex');
process.chdir(__dirname);
const read=file=>fs.readFileSync(file,'utf8');
const {version}=require('./package.json');
require('../lib/feedback.cjs').destination('',require('../lib/feedback-origin.json'));
if(read('config.xml').match(/<widget\b[^>]*\bversion="([^"]+)"/)?.[1]!==version ||
   !/^\d+\.\d+\.\d+$/.test(version))throw Error('TV version mismatch');
const out=path.resolve('build');
const write=(file,data)=>fs.writeFileSync(path.join(out,file),data);
const copy=(from,to)=>fs.cpSync(from,path.join(out,to),{recursive:true});
// Removed assets must not survive the next build or a failed zip attempt.
fs.rmSync(out,{force:true,recursive:true});
fs.rmSync('widget.zip',{force:true});
fs.mkdirSync(path.join(out,'service'),{recursive:true});
const publicFiles=fs.readdirSync('../public').filter(n=>/\.(js|css|html|woff2|svg|mp4)$/.test(n));
for(const file of publicFiles)copy('../public/'+file,'public/'+file);
const photos=new Set(Object.values(require('../lib/pictures/cards.json')).filter(v=>typeof v==='string'));
for(const name of photos)copy('../lib/pictures/'+name,'pictures/'+name);
write('pictures/credits.json',JSON.stringify(require('../lib/pictures/credits.json').filter(p=>photos.has(p.file))));
for(const f of fs.readdirSync('../lib').filter(f=>f.endsWith('-LICENSE.txt')))copy('../lib/'+f,f);
copy('config.xml','config.xml');
copy('../windows/icon.png','icon.png');
write('remote.js',read('updates.js')+'\n'+read('remote.js'));
copy('tv.css','tv.css');
const origin='http://127.0.0.1:3220';
const host=origin+'/host/'+key;
write('boot.js',read('boot.js').replaceAll('WIDGET_ENDPOINT',host));
write('index.html',read('../public/index.html')
  .replaceAll('href="/','href="public/').replaceAll('src="/','src="public/')
  .replace('href="public/style.css"','href="style.css"')
  .replace('<title>', '<script src="$WEBAPIS/webapis/webapis.js"></script><script defer src="boot.js"></script><title>')
  .replace('<script src="public/app.js" defer></script>','<link rel="stylesheet" href="tv.css"><script defer src="host.js"></script><script defer src="remote.js"></script>')
  .replace('<body>','<body><aside id="boot"><img src="icon.png" alt=""><b>ODDWORD</b><span id="bootStatus">Creating a room…</span></aside>')
  .replace('<dialog>', '<footer id="tvFooter"><button id="tvUpdates" aria-haspopup="dialog"><span id="tvVersion">v'+version+'</span><span id="tvStatus" aria-live="polite"></span></button><span id="hints"></span></footer><dialog>'));
write('style.css',read('../public/style.css').replaceAll("url('/","url('public/"));
// Keep phone assets byte-identical. Only the TV loads these fast paths.
function adapt(source,find,to){
  if(!source.includes(find))throw Error('Shared game renderer changed: '+find);
  return source.replace(find,()=>to);
}
let party=read('../public/party.js');
party=adapt(party,"fallback.src='/awake.mp4'","fallback.src='public/awake.mp4'");
write('party.js',party);
write('party.css',read('../public/party.css').replaceAll(':has(.modeCards)',':has(.tvModes:not([hidden]))'));
write('index.html',read('build/index.html').replace('src="public/party.js"','src="party.js"')
  .replace('href="public/party.css"','href="party.css"'));
let source=read('../public/app.js');
// Start on the active choice instead of focusing and scrolling to Close first.
source=adapt(source,'  dialog.showModal();',`  const initial=dialog.querySelector('[aria-pressed=true],#seat,[data-act=confirm],[data-close=no]') ||
    dialog.querySelector('button:not([data-act=dismiss]),input,select');
  if(initial)initial.autofocus=true;
  dialog.showModal();`);
source=adapt(source,"    dialog.querySelector('[aria-pressed=true]').focus();",'');
// Both panels use the shared templates. Keep the inactive one out of layout.
source=adapt(source,"tabs+(modeTab?modePanel()",`tabs+
    '<div class="tvModes"'+(modeTab?'':' hidden')+'>'+modePanel()`);
source=adapt(source,"icon('arrow')):\n    room+btn('start'",`icon('arrow'))+'</div>'+
    '<div class="tvRoom"'+(modeTab?' hidden':'')+'>'+room+btn('start'`);
source=adapt(source,"+playerActions()))+'</section>'","+playerActions())+'</div></section>'");
source=adapt(source,`    modeTab=act==='mode';
    render();
    $('.roomTabs').scrollIntoView({block:'nearest'});`,`    tvScreen.tab(act==='mode');`);
source=adapt(source,'    render();\n    transitions(before,next);',
  '    if(changed || !tvScreen.patch(before,next))render();\n    transitions(before,next);');
source=adapt(source,'refresh();\nlet tick=0;',read('screen.js')+'\nrefresh();\nlet tick=0;');
if(!source.includes("const host = location.pathname === '/host';"))throw Error('Host detection changed');
write('host.js',source.replace("const host = location.pathname === '/host';","const host = true;")
  .replace('src="/crew.svg','src="public/crew.svg')
  .replaceAll('src="/host/', 'src="'+host+'/')
  .replaceAll('src="/avatar/','src="'+host+'/avatar/')
  );
const result=esbuild.buildSync({
  entryPoints:['service.cjs'],bundle:true,platform:'node',format:'cjs',write:false,
  alias:{'node:crypto':path.resolve('compat.cjs')},
  define:{WIDGET_KEY:JSON.stringify(key),PUBLIC_FILES:JSON.stringify(publicFiles)}
});
const svc=babel.transformSync(result.outputFiles[0].text,{
  presets:[['@babel/preset-env',{targets:{ie:'11'},modules:false}]],
  babelrc:false,configFile:false,comments:false,compact:false
}).code;
write('service/index.js',svc);
const archive=path.resolve('../../Oddword-Samsung-TV-'+version+'.wgt');
const files=['config.xml','index.html','icon.png','style.css','host.js','remote.js','tv.css','boot.js','party.js','party.css','public','service','pictures',...fs.readdirSync(out).filter(f=>f.endsWith('-LICENSE.txt'))];
execFileSync('zip',['-q','-X','-r','../widget.zip',...files,'-x','*.DS_Store'],{cwd:out});
fs.renameSync('widget.zip',archive);
console.log(archive);
