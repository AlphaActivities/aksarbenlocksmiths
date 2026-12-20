import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectFreshMikeBaseline } from './mike-fresh-baseline-intake.review.mjs';

const identity = {commit:'5881856e33b53e849c36d0ba1b9c598ed49f4388',version:'299e989c-7101-4cc1-821a-489c1d0f9954',scope:'mike-private-staging',syntheticFixture:true};

for (const [field,value] of Object.entries({commit:'wrong',version:'wrong',scope:'production',syntheticFixture:false})) {
  test('rejects incorrect '+field+' before reading captures', async () => {
    let reads=0;
    await assert.rejects(inspectFreshMikeBaseline({
      readPreviewIdentity:async()=>({...identity,[field]:value}),
      readCapture:async()=>{reads++;throw new Error('unexpected read');}
    }), /Unexpected private baseline identity/);
    assert.equal(reads,0);
  });
}

for (const bytes of [undefined, 'not bytes', new Uint8Array(23), new Uint8Array(16000001)]) {
  test('rejects missing or out of bounds capture bytes', async () => {
    const requested=[];
    await assert.rejects(inspectFreshMikeBaseline({
      readPreviewIdentity:async()=>identity,
      readCapture:async width=>{requested.push(width);return {bytes};}
    }), /Invalid capture bytes/);
    assert.deepEqual(requested,[390]);
  });
}

test('propagates capture provider failure without continuing',async()=>{
  const requested=[];
  await assert.rejects(inspectFreshMikeBaseline({
    readPreviewIdentity:async()=>identity,
    readCapture:async width=>{requested.push(width);throw new Error('provider unavailable');}
  }), /provider unavailable/);
  assert.deepEqual(requested,[390]);
});

import {deflateSync} from 'node:zlib';
import {createHash} from 'node:crypto';
function chunk(type,payload){
 const length=Buffer.alloc(4),crc=Buffer.alloc(4),body=Buffer.concat([Buffer.from(type),payload]);
 length.writeUInt32BE(payload.length);
 let c=0xffffffff;
 for(const value of body){c^=value;for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0);}
 crc.writeUInt32BE((c^0xffffffff)>>>0);
 return Buffer.concat([length,body,crc]);
}
function png(width){
 const h=Buffer.alloc(13);h.writeUInt32BE(width);h.writeUInt32BE(2,4);h[8]=8;h[9]=2;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',h),chunk('IDAT',deflateSync(Buffer.alloc(2*(width*3+1)))),chunk('IEND',Buffer.alloc(0))]);
}
test('valid synthetic captures produce immutable review-only evidence at all three widths',async()=>{
 const reads=[];let checks=0;
 const result=await inspectFreshMikeBaseline({readPreviewIdentity:async()=>{checks++;return identity;},readCapture:async width=>{reads.push(width);return {bytes:png(width)};}});
 assert.deepEqual(reads,[390,820,1440]);assert.equal(checks,2);
 assert.equal(result.executionAuthorized,false);assert.equal(result.historicalProvenanceVerified,false);
 assert.equal(result.independentReviewRequired,true);
 assert.ok(Object.isFrozen(result)&&Object.isFrozen(result.captures));
 for(const c of result.captures){assert.ok(Object.isFrozen(c));assert.equal(c.sha256,createHash('sha256').update(png(c.width)).digest('hex'));assert.match(c.pixelDigest,/^[a-f0-9]{64}$/);}
});
test('wrong viewport rejects before remaining captures',async()=>{
 const reads=[];
 await assert.rejects(inspectFreshMikeBaseline({readPreviewIdentity:async()=>identity,readCapture:async width=>{reads.push(width);return {bytes:png(390)};}}),/Invalid decoded capture/);
 assert.deepEqual(reads,[390,820]);
});
test('changed preview identity after capture rejects the entire set',async()=>{
 let checks=0;
 await assert.rejects(inspectFreshMikeBaseline({readPreviewIdentity:async()=>++checks===1?identity:{...identity,version:'changed'},readCapture:async width=>({bytes:png(width)})}),/Unexpected private baseline identity/);
 assert.equal(checks,2);
});
