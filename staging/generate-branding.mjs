// Independent neutral school emblem. No image from the original school is copied.
import { deflateSync } from 'node:zlib';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
function crc32(buf) {
  let c=0xffffffff;
  for(const byte of buf) { c^=byte; for(let k=0;k<8;k++) c=(c>>>1)^((c&1)?0xedb88320:0); }
  return (c^0xffffffff)>>>0;
}
function chunk(name,data) {
  const type=Buffer.from(name), length=Buffer.alloc(4), crc=Buffer.alloc(4);
  length.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(Buffer.concat([type,data])));
  return Buffer.concat([length,type,data,crc]);
}
function icon(n) {
  const raw=Buffer.alloc(n*(n*4+1));
  const header=Buffer.alloc(13);header.writeUInt32BE(n,0);header.writeUInt32BE(n,4);header[8]=8;header[9]=6;
  for(let y=0;y<n;y++) for(let x=0;x<n;x++){
    const u=(x+.5)/n,v=(y+.5)/n, d=Math.hypot(u-.5,v-.5);
    let rgb=d<.43?[9,38,30]:[4,18,14];
    if(d>.405&&d<.427) rgb=[246,197,58];
    const left=u>=.22&&u<=.48&&v>=.34+(.48-u)*.16&&v<=.68+(.48-u)*.12;
    const right=u>=.52&&u<=.78&&v>=.34+(u-.52)*.16&&v<=.68+(u-.52)*.12;
    if(left||right) rgb=[241,247,242];
    if(u>.48&&u<.52&&v>.34&&v<.7) rgb=[246,197,58];
    if(v>.40&&v<.65&&(left||right)&&Math.abs((v-.40)% .065)<.009&&u>.25&&u<.75)rgb=[31,116,81];
    const at=y*(n*4+1)+1+x*4; raw[at]=rgb[0];raw[at+1]=rgb[1];raw[at+2]=rgb[2];raw[at+3]=255;
  }
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
}
export async function generateBranding(out) {
  const dir=join(out,'assets');await mkdir(dir,{recursive:true});
  for(const [name,n] of [['toss-mark.png',192],['toss-icon-192.png',192],['toss-icon-512.png',512],['toss-fee-receipt-logo.png',192]]) await writeFile(join(dir,name),icon(n));
}
