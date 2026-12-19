import test from 'node:test';
import assert from 'node:assert/strict';
import {deflateSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {makeMikeSixScreenshotVerifier} from './mike-six-screenshot-proof.review.mjs';
import {decodeMikePngPixels} from './mike-png-pixels.review.mjs';
const grantDigest='b'.repeat(64);
const beforeCommit='5881856e33b53e849c36d0ba1b9c598ed49f4388';
const beforeVersion='299e989c-7101-4cc1-821a-489c1d0f9954';
const afterCommit='d39a24009d420f00e1d9bc6b0715f4a326a32069';
const afterVersion='12345678-1234-1234-1234-123456789abc';
const id={assignmentId:'8019',grantDigest,beforeCommit,beforeVersion,afterCommit,afterVersion};
function chunk(type,data){
 const body=Buffer.concat([Buffer.from(type),data]);
 let crc=0xffffffff;
 for(const v of body){crc^=v;for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
 const h=Buffer.alloc(4),t=Buffer.alloc(4);
 h.writeUInt32BE(data.length);t.writeUInt32BE((crc^0xffffffff)>>>0);
 return Buffer.concat([h,body,t]);
}
function png(width,phase='before'){
 const h=Buffer.alloc(13);h.writeUInt32BE(width,0);h.writeUInt32BE(4,4);h[8]=8;h[9]=2;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),
   chunk('IHDR',h),chunk('tEXt',Buffer.concat([Buffer.from('phase'),Buffer.from([0]),Buffer.from(phase)])),chunk('IDAT',deflateSync((()=>{const raw=Buffer.alloc(4*(width*3+1));if(phase==='after')raw[1]=1;return raw;})())),chunk('IEND',Buffer.alloc(0))]);
}
const sha=x=>createHash('sha256').update(x).digest('hex');
function fixture(){
 const files=new Map(),captures=[],reads=[],attestations=[];
 for(const phase of ['before','after'])
  for(const viewport of [390,820,1440]){
   const commit=phase==='before'?beforeCommit:afterCommit;
   const version=phase==='before'?beforeVersion:afterVersion;
   const objectKey=phase+'/'+commit+'/'+version+'/'+viewport+'.png';
   const bytes=png(viewport,phase);
   files.set(objectKey,bytes);
   captures.push({assignmentId:'8019',grantDigest,phase,viewport,commit,version,
     objectKey,sha256:sha(bytes)});
  }
 const storage={get:async key=>{
  reads.push(key);
  return files.has(key)?{arrayBuffer:async()=>files.get(key)}:null;
 }};
 const authenticateCapture=async (capture,scope)=>{
  attestations.push(scope);
  return capture.sha256===sha(files.get(scope.objectKey)??Buffer.from(''));
 };
 const decodePng=decodeMikePngPixels;
 const verifier=makeMikeSixScreenshotVerifier({storage,authenticateCapture,decodePng});
 return {files,captures,reads,attestations,verifier};
}
test('six authenticated private screenshots return one deterministic digest in viewport order',async()=>{
 const f=fixture();
 const proof=await f.verifier({...id,captures:f.captures.slice().reverse()});
 assert.equal(proof.status,'verified');
 assert.equal(proof.assignmentId,'8019');
 assert.equal(proof.captures.length,6);
 assert.deepEqual(proof.captures.map(x=>x.viewport),[390,820,1440,390,820,1440]);
 assert.deepEqual(proof.captures.map(x=>x.phase),['before','before','before','after','after','after']);
 assert.ok(proof.captures.every(x=>x.height===4));
 assert.equal(f.reads.length,6);assert.equal(f.attestations.length,6);
 assert.match(proof.evidenceDigest,/^[a-f0-9]{64}$/);
 assert.ok(Object.isFrozen(proof)&&Object.isFrozen(proof.captures));
 const again=await f.verifier({...id,captures:f.captures});
 assert.equal(again.evidenceDigest,proof.evidenceDigest);
});
test('preserves original 390 object key without new writes',async()=>{
 const f=fixture();
 const proof=await f.verifier({...id,captures:f.captures});
 assert.equal(proof.captures[0].objectKey,
 'before/5881856e33b53e849c36d0ba1b9c598ed49f4388/299e989c-7101-4cc1-821a-489c1d0f9954/390.png');
 assert.equal(f.files.size,6);
});
test('missing, duplicated, or substituted screenshot always fails closed',async()=>{
 const f=fixture();
 for(const captures of [f.captures.slice(1),
    [...f.captures.slice(0,5),f.captures[0]],
    f.captures.map((c,i)=>i===2?{...c,assignmentId:'8020'}:c),
    f.captures.map((c,i)=>i===2?{...c,objectKey:'other'}:c)]){
  await assert.rejects(f.verifier({...id,captures}),/identity|Missing|Invalid/);
 }
});
test('rejects swapped immutable candidate commit or invalid after version',async()=>{
 const f=fixture();
 await assert.rejects(f.verifier({...id,afterCommit:'f'.repeat(40),captures:f.captures}),/Invalid six/);
 await assert.rejects(f.verifier({...id,afterVersion:'not-version',captures:f.captures}),/Invalid six/);
 await assert.rejects(f.verifier({...id,assignmentId:'8020',captures:f.captures}),/Invalid six/);
});
test('rejects untrusted browser metadata before touching storage',async()=>{
 const f=fixture();
 const guarded=makeMikeSixScreenshotVerifier({
  storage:{get:async()=>assert.fail('untrusted screenshot read')},
  authenticateCapture:async()=>false,
  decodePng:async()=>({decoded:true,complete:true,width:390,height:4})
 });
 await assert.rejects(guarded({...id,captures:f.captures}),/attestation/);
});
test('rejects missing object and incorrect PNG byte digest',async()=>{
 const f=fixture(),key=f.captures[1].objectKey;
 f.files.delete(key);
 await assert.rejects(f.verifier({...id,captures:f.captures}),/attestation|unavailable/);
 const second=fixture();
 const change=second.captures[1];
 second.captures[1]={...change,sha256:'f'.repeat(64)};
 const trusted=makeMikeSixScreenshotVerifier({
  storage:{get:async key=>({arrayBuffer:async()=>second.files.get(key)})},
  authenticateCapture:async()=>true,
  decodePng:decodeMikePngPixels
 });
 await assert.rejects(trusted({...id,captures:second.captures}),/digest mismatch/);
});
test('rejects corrupt PNG CRC even if metadata SHA256 matches corrupt bytes',async()=>{
 const f=fixture(),key=f.captures[2].objectKey;
 const b=Buffer.from(f.files.get(key));b[b.length-1]^=1;f.files.set(key,b);
 f.captures[2]={...f.captures[2],sha256:sha(b)};
 await assert.rejects(f.verifier({...id,captures:f.captures}),/CRC/);
});
test('rejects PNG with mismatched viewport even when checksum matches',async()=>{
 const f=fixture(),key=f.captures[4].objectKey,b=png(390);
 f.files.set(key,b);
 f.captures[4]={...f.captures[4],sha256:sha(b)};
 await assert.rejects(f.verifier({...id,captures:f.captures}),/dimensions/);
});
test('rejects missing provider capabilities at construction',()=>{
 assert.throws(()=>makeMikeSixScreenshotVerifier({storage:{}}),/attestation/);
 assert.throws(()=>makeMikeSixScreenshotVerifier({authenticateCapture:async()=>true}),/storage/);
 assert.throws(()=>makeMikeSixScreenshotVerifier({storage:{get:async()=>null},authenticateCapture:async()=>true}),/decoder/);
});

test('reject before and after images that have identical bytes at a viewport',async()=>{
 const f=fixture();
 const original=f.captures[0],after=f.captures[3];
 f.files.set(after.objectKey,Buffer.from(f.files.get(original.objectKey)));
 f.captures[3]={...after,sha256:original.sha256};
 await assert.rejects(f.verifier({...id,captures:f.captures}),/Unchanged before and after screenshot pixels/);
});

test('rejected PNG pixel decode blocks synthetic image with valid chunk CRC and SHA',async()=>{
 const f=fixture(),calls=[];
 const verifier=makeMikeSixScreenshotVerifier({
   storage:{get:async key=>({arrayBuffer:async()=>f.files.get(key)})},
   authenticateCapture:async()=>true,
   decodePng:async (bytes,scope)=>{calls.push(scope);return {width:scope.viewport,height:4,decoded:false,complete:false};}
 });
 await assert.rejects(verifier({...id,captures:f.captures}),/Screenshot pixel decode required/);
 assert.equal(calls.length,1);
});
test('PNG decoder must verify exact image dimensions and complete pixel decoding',async()=>{
 const f=fixture();
 for(const wrong of [
   {width:390,height:5,decoded:true,complete:true},
   {width:820,height:4,decoded:true,complete:true},
   {width:390,height:4,decoded:true,complete:false},
   {width:390,height:4,decoded:false,complete:true},
   null
 ]){
  const verifier=makeMikeSixScreenshotVerifier({
   storage:{get:async key=>({arrayBuffer:async()=>f.files.get(key)})},
   authenticateCapture:async()=>true,
   decodePng:async()=>wrong
  });
  await assert.rejects(verifier({...id,captures:f.captures}),/Screenshot pixel decode required/);
 }
});

test('rejects identical reconstructed pixels despite different PNG metadata and file hashes',async()=>{
 const f=fixture(),after=f.captures[3];
 const differentMetadata=png(390,'before metadata changed');
 assert.notEqual(sha(differentMetadata),f.captures[0].sha256);
 f.files.set(after.objectKey,differentMetadata);
 f.captures[3]={...after,sha256:sha(differentMetadata)};
 await assert.rejects(f.verifier({...id,captures:f.captures}),
  /Unchanged before and after screenshot pixels/);
});
