// Only accept the small, single-scan JPEG produced by the crop canvas.
// Strip optional metadata before sharing it with the room.
function decodePhoto(value) {
  function requireValid(ok) {
    if (!ok) throw new Error('Invalid avatar. Choose another image.');
  }
  requireValid(typeof value==='string' && value.length<=32768);
  const bytes=Buffer.from(value,'base64');
  requireValid(bytes.length>=128 && bytes.toString('base64')===value && bytes.readUInt16BE(0)===0xffd8);
  const parts=[bytes.subarray(0,2)];
  let frame=false, quant=false, huffman=false, restartInterval=0;
  for (let i=2;i+4<bytes.length;) {
    const marker=bytes[i+1], length=bytes.readUInt16BE(i+2), end=i+2+length;
    requireValid(bytes[i]===255 && length>=2 && end<=bytes.length);
    if (marker===0xc0) {
      requireValid(!frame && length===17 && bytes[i+4]===8 && bytes[i+9]===3 &&
        bytes.readUInt16BE(i+5)===160 && bytes.readUInt16BE(i+7)===160);
      frame=true;
    } else if (marker===0xdb) {
      requireValid(length>=67);
      quant=true;
    } else if (marker===0xc4) {
      requireValid(length>=20);
      huffman=true;
    } else if (marker===0xdd) {
      // WebKit's canvas encoder uses a JPEG restart interval (DRI).
      requireValid(length===4 && !restartInterval);
      restartInterval=bytes.readUInt16BE(i+4);
    } else if (marker===0xda) {
      requireValid(frame && quant && huffman && length===12 && bytes[i+4]===3 && end+8<bytes.length);
      let restart=0;
      for (let j=end;j<bytes.length-2;j++) {
        if (bytes[j]!==255) continue;
        const code=bytes[++j];
        if (code===0) continue; // Escaped 0xff in the compressed data.
        requireValid(restartInterval && code===0xd0+restart);
        restart=(restart+1)%8;
      }
      requireValid(bytes.readUInt16BE(bytes.length-2)===0xffd9);
      return Buffer.concat([...parts,bytes.subarray(i)]);
    } else {
      requireValid(marker>=0xe0 && marker<=0xef);
      i=end;
      continue;
    }
    parts.push(bytes.subarray(i,end));
    i=end;
  }
  requireValid(false);
}
module.exports={decodePhoto};
