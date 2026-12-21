import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {deflateSync} from 'node:zlib';
import {makeMikeDurableRecoveryFinisher} from './mike-durable-recovery-finish.review.mjs';
import {decodeMikePngPixels} from './mike-png-pixels.review.mjs';
const grantDigest='b'.repeat(64),lease='12345678-1234-1234-1234-123456789abc';
const input={assignmentId:'8019',grantDigest,instanceId:'alpha-v2-recovery-8019-'+grantDigest,lease,
 beforeCommit:'5881856e33b53e849c36d0ba1b9c598ed49f4388',
 beforeVersion:'299e989c-7101-4cc1-821a-489c1d0f9954',
 afterCommit:'d39a24009d420f00e1d9bc6b0715f4a326a32069',
 afterVersion:'12345678-1234-1234-1234-123456789abc'};
const sha=b=>createHash('sha256').update(b).digest('hex');
function chunk(type,data){
 const body=Buffer.concat([Buffer.from(type),data]);
 let crc=0xffffffff;
 for(const byte of body){crc^=byte;for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
 const a=Buffer.alloc(4),z=Buffer.alloc(4);
 a.writeUInt32BE(data.length);z.writeUInt32BE((crc^0xffffffff)>>>0);
 return Buffer.concat([a,body,z]);
}
function png(width,phase='before'){
 const header=Buffer.alloc(13);header.writeUInt32BE(width,0);header.writeUInt32BE(2,4);
 header[8]=8;header[9]=2;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),
 chunk('IHDR',header),chunk('tEXt',Buffer.concat([Buffer.from('phase'),Buffer.from([0]),Buffer.from(phase)])),chunk('IDAT',deflateSync((()=>{const raw=Buffer.alloc(2*(width*3+1));if(phase==='after')raw[1]=1;return raw;})())),chunk('IEND',Buffer.alloc(0))]);
}
function fixture(){
 const captures=[],files=new Map(),stats={auth:0,reads:0,put:0,create:0,finish:0,verify:0};
 let receipt=null,durable=null;
 for(const phase of ['before','after'])for(const viewport of [390,820,1440]){
  const commit=phase==='before'?input.beforeCommit:input.afterCommit;
  const version=phase==='before'?input.beforeVersion:input.afterVersion;
  const objectKey=phase+'/'+commit+'/'+version+'/'+viewport+'.png';
  const bytes=png(viewport,phase);
  files.set(objectKey,bytes);
  captures.push({assignmentId:'8019',grantDigest,phase,viewport,commit,version,objectKey,sha256:sha(bytes)});
 }
 const deps={
  storage:{get:async key=>{stats.reads++;const b=files.get(key);
   return b?{arrayBuffer:async()=>b}:null;}},
  authenticateCapture:async capture=>files.has(capture.objectKey),
  decodePng:decodeMikePngPixels,
  verifyAuthorization:async()=>{stats.auth++;},
  putReceiptIfAbsent:async(key,bytes,digest)=>{
   stats.put++;
   if(receipt===null){receipt=Buffer.from(bytes);stats.create++;}
   else if(!receipt.equals(Buffer.from(bytes)))throw Error('immutable conflict');
   return {created:stats.create===stats.put,objectKey:key,sha256:digest};
  },
  readReceipt:async()=>receipt,
  finish:async args=>{stats.finish++;durable={assignmentId:'8019',instanceId:args.instanceId,
   grantDigest,visualEvidenceDigest:args.digest,status:'verified'};return durable;},
  verifyCompletion:async()=>{stats.verify++;return durable;}
 };
 return {captures,files,stats,deps,make:()=>makeMikeDurableRecoveryFinisher(deps)};
}
test('completes only after all six PNGs and independent storage receipt verify',async()=>{
 const f=fixture(),run=f.make();
 const result=await run({...input,captures:f.captures});
 assert.equal(result.status,'verified');
 assert.equal(result.screenshotCount,6);
 assert.equal(result.receiptObjectKey,'alpha-v2/private-evidence/8019/receipt.json');
 assert.equal(f.stats.reads,6);
 assert.deepEqual([f.stats.put,f.stats.create,f.stats.finish,f.stats.verify],[1,1,1,1]);
 assert.ok(f.stats.auth>=4);
 assert.match(result.receiptSha256,/^[a-f0-9]{64}$/);
 const same=await run({...input,captures:f.captures});
 assert.equal(same.receiptSha256,result.receiptSha256);
 assert.equal(f.stats.create,1);
});
test('invalid scope fails before provider reads or receipt writes',async()=>{
 const f=fixture();
 await assert.rejects(f.make()({...input,assignmentId:'8020',captures:f.captures}),/Invalid recovery completion identity/);
 assert.deepEqual([f.stats.reads,f.stats.put,f.stats.finish],[0,0,0]);
});
test('missing one screenshot fails before receipt or database write',async()=>{
 const f=fixture(),key=f.captures[5].objectKey;
 f.files.delete(key);
 await assert.rejects(f.make()({...input,captures:f.captures}),/attestation|unavailable/);
 assert.equal(f.stats.put,0);assert.equal(f.stats.finish,0);
});
test('missing private receipt readback prevents database completion',async()=>{
 const f=fixture();
 f.deps.readReceipt=async()=>null;
 await assert.rejects(f.make()({...input,captures:f.captures}),/Persisted private receipt mismatch/);
 assert.equal(f.stats.put,1);assert.equal(f.stats.finish,0);
});
test('do not mark completed if independent DB proof is missing',async()=>{
 const f=fixture();
 f.deps.verifyCompletion=async()=>null;
 await assert.rejects(f.make()({...input,captures:f.captures}),/Independent durable completion proof/);
 assert.equal(f.stats.finish,1);
});
test('reject changed signer grant at the commit gate',async()=>{
 const f=fixture();
 f.deps.verifyAuthorization=async()=>{if(++f.stats.auth===3)throw Error('grant revoked')};
 await assert.rejects(f.make()({...input,captures:f.captures}),/grant revoked/);
 assert.equal(f.stats.put,1);assert.equal(f.stats.finish,0);
});
test('reject persisted replacement receipt with mismatching contents',async()=>{
 const f=fixture();
 f.deps.readReceipt=async()=>new Uint8Array([1,2,3]);
 await assert.rejects(f.make()({...input,captures:f.captures}),/Persisted private receipt mismatch/);
 assert.equal(f.stats.finish,0);
});
test('reject dishonest immutable object acknowledgment',async()=>{
 const f=fixture();f.deps.putReceiptIfAbsent=async()=>({created:true,objectKey:'wrong',sha256:'a'.repeat(64)});
 await assert.rejects(f.make()({...input,captures:f.captures}),/Immutable receipt store rejected/);
 assert.equal(f.stats.finish,0);
});
test('rejects missing independent completion capability',()=>{
 const f=fixture();delete f.deps.verifyCompletion;
 assert.throws(()=>f.make(),/Missing private completion capability verifyCompletion/);
});

test('decoder rejection fails before any immutable receipt write or SQL completion',async()=>{
 const f=fixture();
 f.deps.decodePng=async()=>({decoded:false,complete:false,width:390,height:2});
 await assert.rejects(f.make()({...input,captures:f.captures}),/Screenshot pixel decode required/);
 assert.equal(f.stats.put,0);
 assert.equal(f.stats.finish,0);
});
