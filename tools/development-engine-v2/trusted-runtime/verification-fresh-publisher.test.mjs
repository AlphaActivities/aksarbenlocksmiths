import test from 'node:test';
import assert from 'node:assert/strict';
import {publishFreshVerificationRequest} from './verification-fresh-publisher.mjs';
import {makeFreshVerificationRequest} from './verification-fresh-request.mjs';
const base='d2486b2cd3b26e17419c1e59a21d6b9cbe0398b4';
const approved={batchId:'998',client:'mike',policy:{additionalSpend:0,productionAllowed:false,noLiveCustomerDataWrites:true,stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,autonomousExecutionRequired:true},tasks:[{position:1,dependsOn:[],objective:'Synthetic verification',acceptance:'Verify',execution:{mode:'verify-only',base,suite:'notification-healthy'}}]};
const envelope=makeFreshVerificationRequest(approved,1,'a'.repeat(32));
function fixture(){
 const head='1'.repeat(40),treeSha='2'.repeat(40),commitSha='3'.repeat(40);
 let current=head;
 const writes=[];
 const request=async(path,method='GET',body)=>{
  if(method!=='GET')writes.push({path,method,body});
  if(path.endsWith('/git/ref/heads/dev/development-engine-v2-results'))return {ref:'refs/heads/dev/development-engine-v2-results',object:{sha:current}};
  if(path.endsWith('/git/commits/'+head))return {sha:head,tree:{sha:'4'.repeat(40)}};
  if(path.endsWith('/git/trees')&&method==='POST')return {sha:treeSha};
  if(path.endsWith('/git/commits')&&method==='POST')return {sha:commitSha,tree:{sha:treeSha},parents:[{sha:head}]};
  if(path.endsWith('/git/refs/heads/dev/development-engine-v2-results')&&method==='PATCH'){current=commitSha;return {ok:true}};
  throw Error('Unexpected route '+method+' '+path);
 };
 return {request,writes,setHead:x=>current=x};
}
test('publish exactly one isolated JSON request and never client code',async()=>{
 const f=fixture();const result=await publishFreshVerificationRequest({approved,envelope,request:f.request,verifyGuards:async()=>true});
 assert.equal(result.sha,'3'.repeat(40));
 assert.equal(f.writes.length,3);
 assert.equal(f.writes[0].body.tree.length,1);
 assert.equal(f.writes[0].body.tree[0].path,'tools/development-engine-v2/qa/verification-request.json');
 assert.equal(f.writes[2].method,'PATCH');
 assert.equal(f.writes[2].body.force,false);
});
test('unapproved suite rejected before any write',async()=>{
 const f=fixture();
 await assert.rejects(publishFreshVerificationRequest({approved,envelope:{...envelope,suite:'notification-denied'},request:f.request,verifyGuards:async()=>true}),/trusted approval/);
 assert.equal(f.writes.length,0);
});
test('missing production guard rejects before any write',async()=>{
 const f=fixture();
 await assert.rejects(publishFreshVerificationRequest({approved,envelope,request:f.request,verifyGuards:async()=>{throw Error('Guard failed')}}),/Guard failed/);
 assert.equal(f.writes.length,0);
});
test('moving branch head blocks promotion',async()=>{
 const f=fixture();let calls=0;
 const req=async(path,method,body)=>{
  const response=await f.request(path,method,body);
  if(path.endsWith('/git/commits')&&method==='POST')f.setHead('5'.repeat(40));
  return response;
 };
 await assert.rejects(publishFreshVerificationRequest({approved,envelope,request:req,verifyGuards:async()=>true}),/head moved/);
 assert.equal(f.writes.filter(x=>x.method==='PATCH').length,0);
});
