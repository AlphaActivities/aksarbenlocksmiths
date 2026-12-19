import test from 'node:test';
import assert from 'node:assert/strict';
import {makeMikeProtectedSignerReaders} from './mike-protected-signer-source.review.mjs';
const sha='d'.repeat(40);
const base='https://api.github.com/repos/AlphaActivities/alpha-v2-independent-signer';
const artifact='policies/mike-staging-evidence-v1.signed.json';
const revocations='policies/revocations.json';
const signed={manifest:'test-manifest',signature:'test-signature',publicKeySpki:'test-key'};
function encoded(path,value){return {path,type:'file',encoding:'base64',content:Buffer.from(JSON.stringify(value)).toString('base64')};}
function fixture({ref=sha,error=false,badPath=false}={}){
 const calls=[];
 const fetchAuthenticated=async(url,init)=>{
  calls.push({url,init});
  if(error)return {ok:false,status:403,json:async()=>({message:'denied'})};
  if(url===base+'/git/ref/heads/main')
   return {ok:true,json:async()=>({ref:'refs/heads/main',object:{type:'commit',sha:ref}})};
  if(url===base+'/contents/'+artifact+'?ref='+sha)
   return {ok:true,json:async()=>encoded(badPath?'different':artifact,signed)};
  if(url===base+'/contents/'+revocations+'?ref='+sha)
   return {ok:true,json:async()=>encoded(revocations,{version:1,revokedIds:[]})};
  throw Error('Unexpected GitHub URL '+url);
 };
 return {readers:makeMikeProtectedSignerReaders({fetchAuthenticated}),calls};
}
test('fetch only the independent main commit and same pinned revision artifacts',async()=>{
 const {readers,calls}=fixture();
 assert.equal(await readers.readSignerHead(),sha);
 assert.deepEqual(await readers.readPublishedAt(sha),signed);
 assert.deepEqual(await readers.readRevocationsAt(sha),{version:1,revokedIds:[]});
 assert.deepEqual(calls.map(x=>x.url),[
  base+'/git/ref/heads/main',base+'/contents/'+artifact+'?ref='+sha,
  base+'/contents/'+revocations+'?ref='+sha]);
 assert.ok(calls.every(x=>x.init.method==='GET'&&x.init.headers['Cache-Control']==='no-store'));
});
test('reject untrusted GitHub branch head',async()=>{
 const x=fixture({ref:'bad'});
 await assert.rejects(x.readers.readSignerHead(),/Unexpected protected signer head/);
});
test('reject wrong published signer path',async()=>{
 const x=fixture({badPath:true});
 await assert.rejects(x.readers.readPublishedAt(sha),/Unexpected protected signer path/);
});
test('reject inaccessible protected signer without assuming authorization',async()=>{
 const x=fixture({error:true});
 await assert.rejects(x.readers.readSignerHead(),/read unavailable/);
});
test('reject invented refs before any GitHub traffic',async()=>{
 const x=fixture();
 await assert.rejects(x.readers.readPublishedAt('main'),/Untrusted protected signer revision/);
 assert.equal(x.calls.length,0);
});
test('reject malformed response content without signing',async()=>{
 const readers=makeMikeProtectedSignerReaders({fetchAuthenticated:async()=>({
  ok:true,json:async()=>({path:artifact,type:'file',encoding:'base64',content:'%%%INVALID'})
 })});
 await assert.rejects(readers.readPublishedAt(sha),/Invalid GitHub signer base64/);
});
