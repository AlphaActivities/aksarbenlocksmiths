import test from 'node:test';
import assert from 'node:assert/strict';
import {makeMikeRecoveryStorage} from './mike-recovery-storage.review.mjs';
const identity={assignmentId:'8019',manifestDigest:'a'.repeat(64),commit:'b'.repeat(40),version:'12345678-1234-1234-1234-123456789abc',viewport:390};
const bytes=Uint8Array.from([137,80,78,71,13,10,26,10,...Array(16).fill(0)]);
const sha256=Buffer.from(await crypto.subtle.digest('SHA-256',bytes)).toString('hex');
const checkpoint={...identity,phase:'before',sha256,objectKey:'alpha-v2/private-evidence/8019/before/'+identity.commit+'/'+identity.version+'/390.png'};
function fixture({verify=true,missing=false}={}) {
 let reads=0;
 const restore=makeMikeRecoveryStorage({verifyMetadata:async()=>verify,storage:{get:async()=>{reads++;return missing?null:{arrayBuffer:async()=>bytes.buffer};}}});
 return {restore,reads:()=>reads};
}
test('restores matching authenticated bytes',async()=>{const f=fixture();assert.deepEqual((await f.restore({identity,checkpoint})).bytes,bytes);assert.equal(f.reads(),1);});
test('rejects wrong path before read',async()=>{const f=fixture();await assert.rejects(f.restore({identity,checkpoint:{...checkpoint,objectKey:'other'}}),/permitted/);assert.equal(f.reads(),0);});
test('rejects unauthenticated metadata before read',async()=>{const f=fixture({verify:false});await assert.rejects(f.restore({identity,checkpoint}),/Unauthenticated/);assert.equal(f.reads(),0);});
test('rejects missing object',async()=>{await assert.rejects(fixture({missing:true}).restore({identity,checkpoint}),/unavailable/);});
test('rejects digest mismatch',async()=>{await assert.rejects(fixture().restore({identity,checkpoint:{...checkpoint,sha256:'f'.repeat(64)}}),/digest mismatch/);});
test('rejects other assignments before read',async()=>{const f=fixture();await assert.rejects(f.restore({identity:{...identity,assignmentId:'8020'},checkpoint}),/identity/);assert.equal(f.reads(),0);});
