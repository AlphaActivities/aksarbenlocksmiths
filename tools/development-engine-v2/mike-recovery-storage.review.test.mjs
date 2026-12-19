import test from 'node:test';
import assert from 'node:assert/strict';
import {makeMikeRecoveryStorage} from './mike-recovery-storage.review.mjs';
const identity={assignmentId:'8019',manifestDigest:'a'.repeat(64),commit:'b'.repeat(40),version:'12345678-1234-1234-1234-123456789abc',viewport:390};
import {deflateSync} from 'node:zlib';
function chunk(type,data){
 const body=Buffer.concat([Buffer.from(type),data]);
 let crc=0xffffffff;
 for(const byte of body){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
 const len=Buffer.alloc(4),tail=Buffer.alloc(4);len.writeUInt32BE(data.length);tail.writeUInt32BE((crc^0xffffffff)>>>0);
 return Buffer.concat([len,body,tail]);
}
const h=Buffer.alloc(13);h.writeUInt32BE(390,0);h.writeUInt32BE(1,4);h[8]=8;h[9]=2;
const bytes=Uint8Array.from(Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',h),chunk('IDAT',deflateSync(Buffer.alloc(390*3+1))),chunk('IEND',Buffer.alloc(0))]));
const sha256=Buffer.from(await crypto.subtle.digest('SHA-256',bytes)).toString('hex');
const checkpoint={...identity,phase:'before',sha256,objectKey:'before/'+identity.commit+'/'+identity.version+'/390.png'};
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

test('matches actual preserved Supabase 8019 checkpoint key',async()=>{
 const actual={...identity,commit:'5881856e33b53e849c36d0ba1b9c598ed49f4388',
    version:'299e989c-7101-4cc1-821a-489c1d0f9954'};
 const actualKey='before/'+actual.commit+'/'+actual.version+'/390.png';
 let requested=false;
 const read=makeMikeRecoveryStorage({
   storage:{get:async key=>{assert.equal(key,actualKey);requested=true;return {arrayBuffer:async()=>bytes.buffer};}},
   verifyMetadata:async()=>true
 });
 const restored=await read({identity:actual,checkpoint:{...actual,phase:'before',sha256,objectKey:actualKey}});
 assert.equal(restored.identity.viewport,390);
 assert.equal(requested,true);
});
test('rejects legacy nonexistent prefix before any object read',async()=>{
 const f=fixture();
 await assert.rejects(f.restore({identity,checkpoint:{...checkpoint,
   objectKey:'alpha-v2/private-evidence/8019/'+checkpoint.objectKey}}),/permitted storage path/);
 assert.equal(f.reads(),0);
});
