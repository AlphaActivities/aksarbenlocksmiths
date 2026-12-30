import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {deflateSync} from 'node:zlib';
import {plan as makePlan} from '../../mike-github-route-fixture.review.mjs';
import {decodeMikePngPixels} from '../../mike-png-pixels.review.mjs';
import {bindCapturedPhaseReview,verifySixBoundCapturesReview} from './mike-github-six-capture-binding.review.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const W=[390,820,1440];const plan=makePlan();
function crc32(buf){let c=0xffffffff;for(const b of buf){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0)}return(c^0xffffffff)>>>0}
function chunk(name,data){const payload=Buffer.concat([Buffer.from(name),data]),length=Buffer.alloc(4),crc=Buffer.alloc(4);length.writeUInt32BE(data.length);crc.writeUInt32BE(crc32(payload));return Buffer.concat([length,payload,crc])}
function png(w,v){const head=Buffer.alloc(13);head.writeUInt32BE(w,0);head.writeUInt32BE(1000,4);head[8]=8;head[9]=2;const raw=Buffer.alloc((w*3+1)*1000,v);for(let y=0;y<1000;y++)raw[y*(w*3+1)]=0;return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',head),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))])}
async function fixture(phase,visual=phase==='before'?17:42){
 const op=JSON.parse(plan.canonical).ops.find(o=>o.phase===phase&&o.kind==='capture-phase');
 const files=await Promise.all(W.map(async w=>{const bytes=png(w,visual);const decoded=await decodeMikePngPixels(bytes);return {width:w,height:1000,bytes,sha256:sha(bytes),pixelDigest:decoded.pixelDigest,proofDigest:sha(phase+':'+w)}}));
 return {phase,planDigest:plan.digest,operationDigest:op.digest,ledgerSlot:op.slot,closureProofDigest:sha(phase+' closure'),files};
}
const before=await fixture('before'),after=await fixture('after'),samePixels=await fixture('after',17);
const bind=(c,verifyClosedCapture=async()=>true,ph=c.phase)=>bindCapturedPhaseReview({plan,phase:ph,capturedPhase:c,verifyClosedCapture});
test('six synthetic PNG byte buffers bind to unique 12 canonical ledger operations and semantic slots',async()=>{
 const b=await bind(before),a=await bind(after);const check=verifySixBoundCapturesReview(b,a);assert.deepEqual([check.semanticSlots,check.operationSlots,check.distinctDecodedPairs],[6,12,3]);
 const p=JSON.parse(plan.canonical);
 for(const x of [...b,...a]){assert.equal(sha(x.bytes),x.permit.sha256);for(const o of x.operations){const planned=p.ops.find(z=>z.slot===o.descriptor.ledgerSlot);assert.equal(planned.digest,o.digest);assert.notEqual(x.permit.writeOperation.ledgerSlot,x.permit.readOperation.ledgerSlot);assert.equal(o.descriptor.key,planned.payload.key);assert.equal(o.descriptor.length,x.bytes.length);assert.equal(o.descriptor.sha256,sha(x.bytes));}}
});
test('closure observer sees actual exact file metadata and rejects unverified phase',async()=>{
 let called=0;await assert.rejects(bind(before,async o=>{called++;assert.equal(o.files.length,3);assert.equal(o.closureProofDigest,before.closureProofDigest);assert.deepEqual(o.files.map(f=>f.sha256),before.files.map(f=>f.sha256));return false}));assert.equal(called,1);
});
test('wrong capture phase, operation, or ledger slot stops prior to verification',async()=>{
 let called=0;const verify=async()=>{called++;return true};
 for(const bad of [{...before,phase:'after'},{...before,operationDigest:sha('fake')},{...before,ledgerSlot:before.ledgerSlot+1}])await assert.rejects(bind(bad,verify,'before'));
 assert.equal(called,0);
});
test('missing, duplicate and malformed file set rejected',async()=>{
 for(const files of [before.files.slice(0,2),[before.files[0],before.files[0],before.files[2]],[...before.files.slice(0,2),{...before.files[2],height:999}]]) await assert.rejects(bind({...before,files}));
});
test('altered bytes, forged digest, or wrong dimensions fail independent decoder',async()=>{
 const first=before.files[0],bytes=Buffer.from(first.bytes);bytes[bytes.length-1]^=1;
 for(const bad of [{...first,bytes},{...first,bytes,sha256:sha(bytes)},{...first,pixelDigest:sha('forged')},{...first,bytes:before.files[1].bytes,sha256:before.files[1].sha256,pixelDigest:before.files[1].pixelDigest}])await assert.rejects(bind({...before,files:[bad,...before.files.slice(1)]}));
});
test('caller mutation during verification and output mutation cannot change retained bytes',async()=>{
 const c=structuredClone(before);
 const result=await bind(c,async()=>{c.files[0].bytes.fill(1);return true});
 const copy=result[0].bytes;copy.fill(2);assert.equal(sha(result[0].bytes),before.files[0].sha256);
});
test('same decoded pixels, reversed phases, or copied objects rejected in pair gate',async()=>{
 const b=await bind(before),a=await bind(after),s=await bind(samePixels);
 assert.throws(()=>verifySixBoundCapturesReview(b,s));assert.throws(()=>verifySixBoundCapturesReview(a,b));assert.throws(()=>verifySixBoundCapturesReview(b.map(x=>({...x})),a));
});
test('canonical plan tamper fails before observer',async()=>{
 const bad={canonical:plan.canonical.replace('disposable-route-review-only','live'),digest:plan.digest};let called=0;
 await assert.rejects(bindCapturedPhaseReview({plan:bad,phase:'before',capturedPhase:before,verifyClosedCapture:async()=>{called++;return true}}));assert.equal(called,0);
});
