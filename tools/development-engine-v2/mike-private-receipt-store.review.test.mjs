import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {makeMikePrivateReceiptStore} from './mike-private-receipt-store.review.mjs';
const key='alpha-v2/private-evidence/8019/receipt.json';
const grantDigest='b'.repeat(64);
const receipt={version:1,assignmentId:'8019',instanceId:'alpha-v2-recovery-8019-'+grantDigest,
 grantDigest,visualEvidenceDigest:'c'.repeat(64),screenshots:[
  ...['before','after'].flatMap(phase=>[390,820,1440].map(viewport=>({
   phase,viewport,objectKey:phase+'/review/'+viewport+'.png',sha256:'d'.repeat(64)
  })))
 ]};
const bytes=new TextEncoder().encode(JSON.stringify(receipt));
const sha=createHash('sha256').update(bytes).digest('hex');
function fixture(reply={ok:true,status:200}){
 const calls=[];
 const fetchAuthenticated=async(url,init)=>{
  calls.push({url,init});
  return typeof reply==='function'?reply(url,init):reply;
 };
 return {ports:makeMikePrivateReceiptStore({fetchAuthenticated}),calls};
}
test('create-only authenticated upload has exact private bucket path and never enables overwrite',async()=>{
 const f=fixture({ok:true,status:201});
 const answer=await f.ports.putReceiptIfAbsent(key,bytes,sha);
 assert.deepEqual(answer,{created:true,objectKey:key,sha256:sha});
 assert.equal(f.calls.length,1);
 assert.equal(f.calls[0].url,
  'https://zkmpjxqalntloinlaxmh.supabase.co/storage/v1/object/alpha-v2-mike-evidence/'+key);
 assert.equal(f.calls[0].init.method,'POST');
 assert.equal(f.calls[0].init.headers['x-upsert'],'false');
 assert.equal(f.calls[0].init.body,bytes);
 assert.equal(f.calls[0].init.headers['Content-Type'],'application/json');
});
test('known storage conflict never overwrites and requires caller to read bytes',async()=>{
 for(const response of [
  {ok:false,status:409},
  {ok:false,status:400,json:async()=>({error:'Duplicate'})},
  {ok:false,status:400,json:async()=>({code:'ResourceAlreadyExists'})}
 ]){
  const f=fixture(response);
  const result=await f.ports.putReceiptIfAbsent(key,bytes,sha);
  assert.equal(result.created,false);
  assert.equal(f.calls.length,1);
 }
});
test('fail closed on ambiguous duplicate or network failures, no false receipt',async()=>{
 for(const response of [
  {ok:false,status:500}, {ok:false,status:400,json:async()=>({error:'Denied'})},
  {ok:true,status:204},null
 ]){
  const f=fixture(response);
  await assert.rejects(f.ports.putReceiptIfAbsent(key,bytes,sha));
  assert.equal(f.calls.length,1);
 }
});
test('reject modified digest, invalid path or invalid receipt before any network request',async()=>{
 const f=fixture(),mutated=new TextEncoder().encode(JSON.stringify({...receipt,assignmentId:'8020'}));
 for(const [path,payload,digest] of [
  ['other',bytes,sha],[key,bytes,'a'.repeat(64)],
  [key,mutated,createHash('sha256').update(mutated).digest('hex')],
  [key,new TextEncoder().encode('not JSON'),sha]
 ]){
  await assert.rejects(f.ports.putReceiptIfAbsent(path,payload,digest));
 }
 assert.equal(f.calls.length,0);
});
test('read one private authenticated object by absolute pinned path, no public download',async()=>{
 const f=fixture({status:200,ok:true,headers:{get:()=>String(bytes.length)},
  arrayBuffer:async()=>bytes});
 const result=await f.ports.readReceipt(key);
 assert.deepEqual(result,bytes);
 assert.equal(f.calls[0].init.method,'GET');
 assert.equal(f.calls[0].url,
  'https://zkmpjxqalntloinlaxmh.supabase.co/storage/v1/object/authenticated/alpha-v2-mike-evidence/'+key);
 assert.ok(!f.calls[0].url.includes('/object/public/'));
});
test('read fails closed on missing object, wrong key or oversized response',async()=>{
 const f=fixture({status:404,ok:false});
 await assert.rejects(f.ports.readReceipt(key),/unavailable/);
 await assert.rejects(f.ports.readReceipt('before/other.png'),/Invalid private receipt read path/);
 assert.equal(f.calls.length,1);
 const over=fixture({status:200,ok:true,
  headers:{get:()=>String(60000)},arrayBuffer:async()=>bytes});
 await assert.rejects(over.ports.readReceipt(key),/Oversized private receipt/);
});
test('cannot construct receipt port from a missing private transport',()=>{
 assert.throws(()=>makeMikePrivateReceiptStore({}),/Authenticated private storage transport required/);
});
