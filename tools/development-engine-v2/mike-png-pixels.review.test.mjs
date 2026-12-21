import test from 'node:test';
import assert from 'node:assert/strict';
import {deflateSync} from 'node:zlib';
import {decodeMikePngPixels} from './mike-png-pixels.review.mjs';
function chunk(type,payload){
 const head=Buffer.alloc(4),tail=Buffer.alloc(4);
 const body=Buffer.concat([Buffer.from(type),payload]);head.writeUInt32BE(payload.length);
 let crc=0xffffffff;
 for(const value of body){crc^=value;for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
 tail.writeUInt32BE((crc^0xffffffff)>>>0);
 return Buffer.concat([head,body,tail]);
}
function png({width=390,height=3,channels=3,filter=0,interlace=0,decoded=null,
                color=channels===3?2:6,compress=true,metadata='Mike review test'}={}){
 const ihdr=Buffer.alloc(13);
 ihdr.writeUInt32BE(width);ihdr.writeUInt32BE(height,4);
 ihdr[8]=8;ihdr[9]=color;ihdr[12]=interlace;
 const stride=width*channels;
 const raw=decoded??Buffer.alloc(height*(stride+1));
 if(!decoded)for(let y=0;y<height;y++)raw[y*(stride+1)]=filter;
 const compressed=compress?deflateSync(raw):Buffer.from([0,0,0]);
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),
  chunk('IHDR',ihdr),chunk('tEXt',Buffer.from('software\u0000'+metadata)),
  chunk('IDAT',compressed),chunk('IEND',Buffer.alloc(0))]);
}
test('actually decodes RGB pixels in a complete PNG at all three viewports',async()=>{
 for(const width of [390,820,1440]){
  const decoded=await decodeMikePngPixels(png({width}));
  assert.equal(decoded.decoded,true);
  assert.equal(decoded.complete,true);
  assert.equal(decoded.width,width);
  assert.equal(decoded.height,3);
  assert.equal(decoded.colorChannels,3);
  assert.equal(decoded.pixelBytes,width*3*3);
  assert.match(decoded.pixelDigest,/^[a-f0-9]{64}$/);
  assert.equal(Object.isFrozen(decoded),true);
 }
});
test('actually decodes RGBA8 noninterlaced browser PNG',async()=>{
 const decoded=await decodeMikePngPixels(png({width:820,height:2,channels:4}));
 assert.equal(decoded.colorChannels,4);
 assert.equal(decoded.pixelBytes,820*2*4);
});
test('all PNG filter methods including Paeth must successfully reconstruct rows',async()=>{
 for(let filter=0;filter<=4;filter++){
  const raw=Buffer.alloc(3*(390*3+1));const stride=390*3+1;
  for(let row=0;row<3;row++){
   raw[row*stride]=filter;
   for(let i=1;i<stride;i++)raw[row*stride+i]=(i+row*13)&255;
  }
  assert.equal((await decodeMikePngPixels(png({decoded:raw}))).complete,true);
 }
});
test('rejects valid CRC but deliberately corrupt zlib stream',async()=>{
 await assert.rejects(decodeMikePngPixels(png({compress:false})),/Invalid PNG compressed pixels|Incomplete/);
});
test('rejects CRC tampering before decompression',async()=>{
 const damaged=Buffer.from(png());damaged[damaged.length-1]^=1;
 await assert.rejects(decodeMikePngPixels(damaged),/CRC/);
});
test('rejects decompression bomb with valid zlib and CRC',async()=>{
 const raw=Buffer.alloc(3*(390*3+1)+1);
 await assert.rejects(decodeMikePngPixels(png({decoded:raw})),/Invalid PNG compressed pixels|decoded pixels/);
});
test('rejects compressed data with valid CRC but incomplete scanlines',async()=>{
 const raw=Buffer.alloc(2*(390*3+1));
 await assert.rejects(decodeMikePngPixels(png({decoded:raw})),/Incomplete PNG pixel data/);
});
test('rejects invalid filter even when compressed image otherwise valid',async()=>{
 const raw=Buffer.alloc(3*(390*3+1));raw[0]=5;
 await assert.rejects(decodeMikePngPixels(png({decoded:raw})),/Invalid PNG row filter/);
});
test('rejects unsupported palette, interlace and excess widths',async()=>{
 for(const options of [{color:3},{interlace:1},{width:1441},{height:12001}]){
  await assert.rejects(decodeMikePngPixels(png(options)),/Unsupported browser PNG format/);
 }
});
test('rejects appended bytes after IEND without treating PNG as verified',async()=>{
 await assert.rejects(decodeMikePngPixels(Buffer.concat([png(),Buffer.from([1])])),/Invalid PNG ending/);
});
test('rejects duplicate header as a critical PNG chunk',async()=>{
 const b=png();
 const second=chunk('IHDR',Buffer.alloc(13));
 const rebuilt=Buffer.concat([b.subarray(0,33),second,b.subarray(33)]);
 await assert.rejects(decodeMikePngPixels(rebuilt),/Duplicate PNG header/);
});
test('rejects arbitrary raw payloads and truncated PNG',async()=>{
 await assert.rejects(decodeMikePngPixels(new Uint8Array([1,2,3])),/Untrusted PNG input/);
 const b=png();
 await assert.rejects(decodeMikePngPixels(b.subarray(0,b.length-2)),/Truncated PNG chunk|Invalid PNG length/);
});

test('pixel SHA is independent of PNG text metadata while actual pixel changes are detected',async()=>{
 const first=png({metadata:'first'});
 const second=png({metadata:'different'});
 assert.notDeepEqual(first,second);
 const a=await decodeMikePngPixels(first);
 const b=await decodeMikePngPixels(second);
 assert.equal(a.pixelDigest,b.pixelDigest);
 const raw=Buffer.alloc(3*(390*3+1));raw[1]=77;
 const c=await decodeMikePngPixels(png({decoded:raw,metadata:'first'}));
 assert.notEqual(a.pixelDigest,c.pixelDigest);
});

test('opaque RGB and RGBA images with identical displayed pixels have identical fingerprints',async()=>{
 const width=390,height=3;
 const rgb=Buffer.alloc(height*(width*3+1));
 const rgba=Buffer.alloc(height*(width*4+1));
 for(let y=0;y<height;y++){
  for(let x=0;x<width;x++){
   const rgbOffset=y*(width*3+1)+1+x*3;
   const rgbaOffset=y*(width*4+1)+1+x*4;
   const red=(x+y)&255,green=(x*3)&255,blue=(y*17)&255;
   rgb[rgbOffset]=red;rgb[rgbOffset+1]=green;rgb[rgbOffset+2]=blue;
   rgba[rgbaOffset]=red;rgba[rgbaOffset+1]=green;
   rgba[rgbaOffset+2]=blue;rgba[rgbaOffset+3]=255;
  }
 }
 const before=await decodeMikePngPixels(png({width,height,channels:3,decoded:rgb}));
 const after=await decodeMikePngPixels(png({width,height,channels:4,decoded:rgba,metadata:'different'}));
 assert.equal(before.colorChannels,3);
 assert.equal(after.colorChannels,4);
 assert.equal(before.pixelDigest,after.pixelDigest);
 rgba[4]=128;
 const visiblyDifferent=await decodeMikePngPixels(png({width,height,channels:4,decoded:rgba}));
 assert.notEqual(visiblyDifferent.pixelDigest,before.pixelDigest);
});
