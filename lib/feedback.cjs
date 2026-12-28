'use strict';
const qr=require('./qrcode.cjs');

// The phone opens this public link directly. Never append player or room data.
const url='https://tally.so/r/EqLq1A';

function code(target){
  const q=qr(0,'M');
  q.addData(target);
  q.make();
  return q.createSvgTag({cellSize:10,margin:40,scalable:true});
}

let svg;
module.exports={url,code,get svg(){return svg || (svg=code(url))}};
