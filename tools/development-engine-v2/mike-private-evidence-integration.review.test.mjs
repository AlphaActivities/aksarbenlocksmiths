// Fully isolated proof exercise. Synthetic screenshots and database only.
// Never implies a real user interface capture or live signed authorization.
import test from 'node:test';
import assert from 'node:assert/strict';
import {deflateSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {decodeMikePngPixels} from './mike-png-pixels.review.mjs';
import {makeMikePrivateReceiptStore} from './mike-private-receipt-store.review.mjs';
import {makeMikeDurableRecoveryFinisher} from './mike-durable-recovery-finish.review.mjs';
const grantDigest='b'.repeat(64);
const beforeCommit='5881856e33b53e849c36d0ba1b9c598ed49f4388';
const beforeVersion='299e989c-7101-4cc1-821a-489c1d0f9954';
const afterCommit='d39a24009d420f00e1d9bc6b0715f4a326a32069';
const afterVersion='12345678-1234-1234-1234-123456789abc';
const input={assignmentId:'8019',instanceId:'alpha-v2-recovery-8019-'+grantDigest,
 grantDigest,lease:'12345678-1234-1234-1234-123456789abc',
 beforeCommit,beforeVersion,afterCommit,afterVersion};
const sha=b=>createHash('sha256').update(b).digest('hex');
function chunk(type,content){
 const len=Buffer.alloc(4),crcBytes=Buffer.alloc(4);
 len.writeUInt32BE(content.length);
 const body=Buffer.concat([Buffer.from(type),content]);
 let crc=0xffffffff;
 for(const val of body){crc^=val;for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
 crcBytes.writeUInt32BE((crc^0xffffffff)>>>0);
 return Buffer.concat([len,body,crcBytes]);
}
function validScreenshot(width,phase){
 const h=Buffer.alloc(13);h.writeUInt32BE(width);h.writeUInt32BE(2,4);h[8]=8;h[9]=2;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),
  chunk('IHDR',h),chunk('tEXt',Buffer.from('phase\u0000'+phase)),
  chunk('IDAT',deflateSync((()=>{const raw=Buffer.alloc(2*(width*3+1));if(phase==='after')raw[1]=1;return raw;})())),
  chunk('IEND',Buffer.alloc(0))]);
}
function fixture(){
 const files=new Map(),captures=[],receiptObjects=new Map();
 const stat={auth:0,receiptPosts:0,duplicates:0,receiptGets:0,sqlFinishes:0,dbVerifies:0};
 let sqlReceipt;
 for(const phase of ['before','after'])for(const viewport of [390,820,1440]){
  const commit=phase==='before'?beforeCommit:afterCommit;
  const version=phase==='before'?beforeVersion:afterVersion;
  const key=phase+'/'+commit+'/'+version+'/'+viewport+'.png';
  const bytes=validScreenshot(viewport,phase);
  files.set(key,bytes);
  captures.push({assignmentId:'8019',grantDigest,phase,viewport,commit,version,
   objectKey:key,sha256:sha(bytes)});
 }
 const transport=async(url,options)=>{
  const pathname=new URL(url).pathname;
  if(pathname.endsWith('receipt.json')&&options.method==='POST'){
   stat.receiptPosts++;
   if(receiptObjects.has(pathname)){stat.duplicates++;return {ok:false,status:409};}
   receiptObjects.set(pathname,new Uint8Array(options.body));
   return {ok:true,status:201};
  }
  if(pathname.endsWith('receipt.json')&&options.method==='GET'){
   stat.receiptGets++;
   const stored=receiptObjects.get(pathname.replace('/object/authenticated/','/object/'));
   return stored?{ok:true,status:200,headers:{get:()=>String(stored.length)},
    arrayBuffer:async()=>stored}:{ok:false,status:404};
  }
  throw Error('Unexpected private storage operation');
 };
 const ports=makeMikePrivateReceiptStore({fetchAuthenticated:transport});
 const run=makeMikeDurableRecoveryFinisher({
  storage:{get:async key=>files.has(key)?{arrayBuffer:async()=>files.get(key)}:null},
  authenticateCapture:async()=>true,
  decodePng:decodeMikePngPixels,
  putReceiptIfAbsent:ports.putReceiptIfAbsent,
  readReceipt:ports.readReceipt,
  verifyAuthorization:async()=>{stat.auth++;},
  finish:async args=>{
   stat.sqlFinishes++;
   sqlReceipt={assignmentId:'8019',status:'verified',instanceId:input.instanceId,
    grantDigest,visualEvidenceDigest:args.digest};
   return sqlReceipt;
  },
  verifyCompletion:async()=>{stat.dbVerifies++;return sqlReceipt;}
 });
 return {run,files,captures,receiptObjects,stat};
}
test('real Web PNG inflate, private REST create/readback and DB proof integrate with no external calls',async()=>{
 const f=fixture();
 const first=await f.run({...input,captures:f.captures});
 assert.equal(first.status,'verified');
 assert.equal(first.screenshotCount,6);
 assert.equal(f.stat.receiptPosts,1);
 assert.equal(f.stat.receiptGets,1);
 assert.equal(f.stat.sqlFinishes,1);
 assert.ok(f.stat.auth>=4);
 const again=await f.run({...input,captures:f.captures});
 assert.equal(again.receiptSha256,first.receiptSha256);
 assert.equal(f.stat.duplicates,1);
 assert.equal(f.receiptObjects.size,1);
});
test('storage readback corruption never completes SQL',async()=>{
 const f=fixture();
 const path='/storage/v1/object/alpha-v2-mike-evidence/alpha-v2/private-evidence/8019/receipt.json';
 f.receiptObjects.set(path,new Uint8Array([1,2,3]));
 await assert.rejects(f.run({...input,captures:f.captures}),/Persisted private receipt mismatch/);
 assert.equal(f.stat.sqlFinishes,0);
});
test('invalid screenshot compressed pixels never uploads receipt or marks DB complete',async()=>{
 const f=fixture();
 const path=f.captures[2].objectKey;
 const damaged=Buffer.from(f.files.get(path));
 damaged[damaged.length-1]^=1;
 f.files.set(path,damaged);
 f.captures[2]={...f.captures[2],sha256:sha(damaged)};
 await assert.rejects(f.run({...input,captures:f.captures}),/CRC/);
 assert.equal(f.stat.receiptPosts,0);
 assert.equal(f.stat.sqlFinishes,0);
});
