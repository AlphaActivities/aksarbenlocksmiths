// Synthetic evidence only. Live preflight requires an independently verified
// original hash from an existing trusted private staging authority.
import test from 'node:test';
import assert from 'node:assert/strict';
import {deflateSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {makeMikeOriginalEvidenceGate} from './mike-original-8019-evidence-gate.review.mjs';
const manifest='82c04237483c2e89478310e3517e2cfc4ab3d7c7e4bf38b46b5d1c802251c43c';
const originalCommit='5881856e33b53e849c36d0ba1b9c598ed49f4388';
const originalVersion='299e989c-7101-4cc1-821a-489c1d0f9954';
const objectKey='before/'+originalCommit+'/'+originalVersion+'/390.png';
const plan=Object.freeze({assignmentId:'8019',originalManifest:manifest,
 originalInstance:'alpha-v2-8019-'+manifest,grantDigest:'a'.repeat(64)});
const sha=x=>createHash('sha256').update(x).digest('hex');
function chunk(type,payload){
 const length=Buffer.alloc(4),crc=Buffer.alloc(4),body=Buffer.concat([Buffer.from(type),payload]);
 length.writeUInt32BE(payload.length);
 let c=0xffffffff;
 for(const value of body){c^=value;for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0);}
 crc.writeUInt32BE((c^0xffffffff)>>>0);
 return Buffer.concat([length,body,crc]);
}
function png(){
 const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(390);ihdr.writeUInt32BE(2,4);ihdr[8]=8;ihdr[9]=2;
 const basic=[
  Buffer.from([137,80,78,71,13,10,26,10]),
  chunk('IHDR',ihdr),chunk('IDAT',deflateSync(Buffer.alloc(2*(390*3+1)))),
  chunk('IEND',Buffer.alloc(0))
 ];
 const total=basic.reduce((n,b)=>n+b.length,0),padding=146773-total-12;
 assert.ok(padding>0);
 return Buffer.concat([...basic.slice(0,3),chunk('tEXt',Buffer.alloc(padding)),basic[3]]);
}
function fixture(){
 const bytes=png(),trustedDigest=sha(bytes);
 const checkpoint={assignmentId:'8019',manifestDigest:manifest,commit:originalCommit,
  version:originalVersion,viewport:390,phase:'before',objectKey,sha256:trustedDigest};
 const counts={metadata:0,authentication:0,storage:0};
 const deps={
  readAuthenticatedCheckpoint:async()=>{counts.metadata++;return checkpoint;},
  authenticateCheckpoint:async(record,scope)=>{
   counts.authentication++;
   return record.sha256===trustedDigest&&record.manifestDigest===manifest&&
    scope.assignmentId==='8019'&&scope.viewport===390;
  },
  storage:{get:async key=>{
   counts.storage++;
   return key===objectKey?{arrayBuffer:async()=>bytes}:null;
  }}
 };
 return {deps,counts,checkpoint,bytes,trustedDigest};
}
test('preflight verifies the original 390 private screenshot actual bytes, PNG and pixel data',async()=>{
 const f=fixture(),verify=makeMikeOriginalEvidenceGate(f.deps);
 const output=await verify(plan);
 assert.equal(output.status,'verified');
 assert.equal(output.assignmentId,'8019');
 assert.equal(output.objectKey,objectKey);
 assert.equal(output.sha256,f.trustedDigest);
 assert.equal(output.bytes,146773);
 assert.match(output.pixelDigest,/^[a-f0-9]{64}$/);
 assert.deepEqual(f.counts,{metadata:1,authentication:1,storage:1});
 assert.equal(Object.isFrozen(output),true);
});
test('no independent metadata source, authenticator or private storage means no recovery',()=>{
 const f=fixture();
 for(const key of ['readAuthenticatedCheckpoint','authenticateCheckpoint','storage']){
  const deps={...f.deps};delete deps[key];
  assert.throws(()=>makeMikeOriginalEvidenceGate(deps),/Independent original 8019 checkpoint capabilities required/);
 }
});
test('missing original SHA metadata rejects before any object read',async()=>{
 const f=fixture();delete f.checkpoint.sha256;
 await assert.rejects(makeMikeOriginalEvidenceGate(f.deps)(plan),/Original authenticated checkpoint unavailable/);
 assert.equal(f.counts.authentication,0);
 assert.equal(f.counts.storage,0);
});
test('forged SHA metadata rejected by independent authenticator before any object read',async()=>{
 const f=fixture();f.checkpoint.sha256='f'.repeat(64);
 await assert.rejects(makeMikeOriginalEvidenceGate(f.deps)(plan),/Unauthenticated checkpoint/);
 assert.equal(f.counts.authentication,1);
 assert.equal(f.counts.storage,0);
});
test('signed original manifest identity cannot be substituted by caller',async()=>{
 const f=fixture();
 await assert.rejects(makeMikeOriginalEvidenceGate(f.deps)({...plan,originalManifest:'f'.repeat(64),
  originalInstance:'alpha-v2-8019-'+'f'.repeat(64)}),/Checkpoint identity mismatch|Unauthenticated checkpoint/);
});
test('original object being absent or sized incorrectly must deny recovery',async()=>{
 const f=fixture();
 f.deps.storage.get=async()=>null;
 await assert.rejects(makeMikeOriginalEvidenceGate(f.deps)(plan),/Original private screenshot unavailable/);
 const g=fixture();
 g.deps.storage.get=async()=>({arrayBuffer:async()=>g.bytes.subarray(0,g.bytes.length-1)});
 await assert.rejects(makeMikeOriginalEvidenceGate(g.deps)(plan),/Original screenshot byte count differs/);
});
test('stored bytes can match size yet fail independently authenticated SHA check',async()=>{
 const f=fixture(),mutated=Buffer.from(f.bytes);mutated[100]^=1;
 f.deps.storage.get=async()=>({arrayBuffer:async()=>mutated});
 await assert.rejects(makeMikeOriginalEvidenceGate(f.deps)(plan),/Checkpoint digest mismatch/);
});
test('wrong immutable original PNG key is rejected without reading any storage',async()=>{
 const f=fixture();f.checkpoint.objectKey='before/other/390.png';
 await assert.rejects(makeMikeOriginalEvidenceGate(f.deps)(plan),/Original authenticated checkpoint unavailable/);
 assert.equal(f.counts.storage,0);
});
