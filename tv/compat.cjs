// Older TV service engines ship a smaller Node API than the TV browser.
const crypto = require('crypto');
function randomInt(min,max) {
  if (max===undefined) {max=min;min=0;}
  const width=max-min,limit=4294967296-4294967296%width;
  let n;
  do n=crypto.randomBytes(4).readUInt32BE(0); while(n>=limit);
  return min+n%width;
}
function randomUUID(){
  const b=crypto.randomBytes(16);
  b[6]=(b[6]&15)|64;
  b[8]=(b[8]&63)|128;
  return b.toString('hex').replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/,'$1-$2-$3-$4-$5');
}
if(!Buffer.from)Buffer.from=(str,enc)=>new Buffer(str,enc);
if(!Buffer.prototype.subarray)Buffer.prototype.subarray=Buffer.prototype.slice;
if(!Object.hasOwn)Object.hasOwn=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
if(!Object.entries)Object.entries=o=>Object.keys(o).map(k=>[k,o[k]]);
if(!Object.values)Object.values=o=>Object.keys(o).map(k=>o[k]);
if(!Array.prototype.flat)Array.prototype.flat=function(){return [].concat.apply([],this)};
if(!Array.prototype.flatMap)Array.prototype.flatMap=function(fn){return this.map(fn).flat()};
if(!Array.prototype.includes)Array.prototype.includes=function(v){return this.indexOf(v)!==-1};
if(!Array.prototype.at)Array.prototype.at=function(i){return this[i<0?this.length+i:i]};
module.exports={randomInt,randomUUID};
