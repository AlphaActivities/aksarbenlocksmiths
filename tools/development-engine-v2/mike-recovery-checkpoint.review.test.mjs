import test from 'node:test';
import assert from 'node:assert/strict';
import {restoreMikeCheckpoint} from './mike-recovery-checkpoint.review.mjs';
const identity={assignmentId:'8019',manifestDigest:'a'.repeat(64),commit:'b'.repeat(40),version:'12345678-1234-1234-1234-123456789012',viewport:390};
import {deflateSync} from 'node:zlib';
function chunk(type,data){
 const body=Buffer.concat([Buffer.from(type),data]);
 let crc=0xffffffff;
 for(const byte of body){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
 const len=Buffer.alloc(4),tail=Buffer.alloc(4);len.writeUInt32BE(data.length);tail.writeUInt32BE((crc^0xffffffff)>>>0);
 return Buffer.concat([len,body,tail]);
}
function png(width){
 const h=Buffer.alloc(13);h.writeUInt32BE(width,0);h.writeUInt32BE(1,4);h[8]=8;h[9]=2;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',h),chunk('IDAT',deflateSync(Buffer.alloc(width*3+1))),chunk('IEND',Buffer.alloc(0))]);
}
const bytes=png(390);
const sha256=Buffer.from(await crypto.subtle.digest('SHA-256',bytes)).toString('hex');
const fixture=()=>({identity:{...identity},checkpoint:{...identity,phase:'before',sha256,objectKey:'test-only'},readObject:async()=>bytes,verifyMetadata:async()=>true});
test('matching authenticated checkpoint',async()=>assert.equal((await restoreMikeCheckpoint(fixture())).sha256,sha256));
test('reject unauthenticated metadata',async()=>assert.rejects(restoreMikeCheckpoint({...fixture(),verifyMetadata:async()=>false}),/Unauthenticated/));
for(const key of Object.keys(identity)) test('reject changed '+key,async()=>{const f=fixture();f.checkpoint[key]='wrong';await assert.rejects(restoreMikeCheckpoint(f),/identity mismatch/);});
test('reject changed bytes',async()=>{const changed=Buffer.from(bytes);changed[changed.length-1]^=1;await assert.rejects(restoreMikeCheckpoint({...fixture(),readObject:async()=>changed}),/digest mismatch/);});
test('reject missing object',async()=>assert.rejects(restoreMikeCheckpoint({...fixture(),readObject:async()=>null}),/Invalid checkpoint PNG/));
test('reject wrong phase',async()=>{const f=fixture();f.checkpoint.phase='after';await assert.rejects(restoreMikeCheckpoint(f),/Invalid checkpoint metadata/);});

test('reject authenticated wrong viewport PNG',async()=>{const f=fixture();const wrong=png(820);f.checkpoint.sha256=Buffer.from(await crypto.subtle.digest('SHA-256',wrong)).toString('hex');f.readObject=async()=>wrong;await assert.rejects(restoreMikeCheckpoint(f),/dimensions/);});

for(const viewport of [390,820,1440]) test('restore authenticated viewport '+viewport,async()=>{const f=fixture();const image=png(viewport);f.identity.viewport=viewport;f.checkpoint.viewport=viewport;f.checkpoint.sha256=Buffer.from(await crypto.subtle.digest('SHA-256',image)).toString('hex');f.readObject=async()=>image;assert.equal((await restoreMikeCheckpoint(f)).identity.viewport,viewport);});

for(const [name,mutate,expected] of [
 ['bad CRC',b=>{b[b.length-1]^=1;return b;},/CRC/],
 ['missing IEND',b=>b.subarray(0,b.length-12),/ending/],
 ['trailing bytes',b=>Buffer.concat([b,Buffer.from([0])]),/ending/],
 ['truncated chunk',b=>b.subarray(0,b.length-1),/chunk/]
]) test('reject authenticated '+name,async()=>{
 const f=fixture(), image=mutate(Buffer.from(bytes));
 f.checkpoint.sha256=Buffer.from(await crypto.subtle.digest('SHA-256',image)).toString('hex');
 f.readObject=async()=>image;
 await assert.rejects(restoreMikeCheckpoint(f),expected);
});
