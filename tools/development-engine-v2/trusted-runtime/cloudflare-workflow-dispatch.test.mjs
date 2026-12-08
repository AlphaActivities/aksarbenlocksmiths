import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {makeCloudflareWorkflowDispatcher} from './cloudflare-workflow-dispatch.mjs';
const canon=x=>Array.isArray(x)?x.map(canon):x&&typeof x==='object'?
 Object.fromEntries(Object.keys(x).sort().map(k=>[k,canon(x[k])])):x;
const encode=x=>JSON.stringify(canon(x));
const manifest={
 batchId:'002',client:'mike',
 policy:{additionalSpend:0,productionAllowed:false,noLiveCustomerDataWrites:true,
  stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,autonomousExecutionRequired:true},
 tasks:[{position:1,assignmentId:'011',objective:'Visually improve hamburger button',
  acceptance:'Verify accessible menu opens and closes on iPhone and desktop',
  dependsOn:[],execution:{mode:'scoped-ai-multi',base:'a'.repeat(40),
   targets:[{path:'src/admin/main.tsx',anchor:'const inspectedHamburger = true;',maxReplacementChars:200}]}}]
};
const manifestDigest=createHash('sha256').update(encode(manifest)).digest('hex');
const instanceId='alpha-v2-standing-development-002-v2';
const ack={success:true,result:{id:instanceId,workflow_id:'e'.repeat(36),version_id:'f'.repeat(36),status:'queued'}};
const request={instanceId,manifest,manifestDigest};
const saved={batchId:'002',approvalCommit:'b'.repeat(40),manifest,
 tasks:[{position:1,dependencies:[],status:'queued'}]};
function fake(fetcher,readRegistered=async()=>structuredClone(saved),enabled=true){
 return makeCloudflareWorkflowDispatcher({
  accountId:'a'.repeat(32),apiToken:'synthetic-test-token-not-real',
  fetcher,readRegistered,enabled
 });
}
test('trusted adapter reuses deployed Workflow using Cloudflare documented JSON params string',async()=>{
 let requests=0;
 const fn=fake(async(url,init)=>{
  requests++;
  assert.match(url,/\/workflows\/alpha-v2-dynamic-activation\/instances$/);
  assert.equal(init.method,'POST');
  assert.equal(init.redirect,'manual');
  const body=JSON.parse(init.body);
  assert.equal(body.instance_id,instanceId);
  assert.equal(typeof body.params,'string');
  assert.equal(JSON.parse(body.params).manifestDigest,manifestDigest);
  return {status:200,ok:true,json:async()=>ack};
 });
 const result=await fn(request);
 assert.equal(result.status,'created');assert.equal(requests,1);
});
test('not enabled and missing approval never dispatch',async()=>{
 let calls=0;
 const network=async()=>{calls++;throw Error('network blocked')};
 await assert.rejects(fake(network,undefined,false)(request),/disabled/);
 await assert.rejects(fake(network,async()=>null)(request),/signed Supabase receipt/);
 assert.equal(calls,0);
});
test('manifest change and forged checksum reject before sending any request',async()=>{
 let calls=0;
 const fn=fake(async()=>{calls++;throw Error('network blocked')});
 await assert.rejects(fn({...request,manifestDigest:'0'.repeat(64)}),/scope mismatch/);
 await assert.rejects(fn({...request,manifest:{...manifest,
  policy:{...manifest.policy,productionAllowed:true}}}),/scope mismatch/);
 assert.equal(calls,0);
});
test('Cloudflare HTTP 409 is safe only if immutable instance params match',async()=>{
 let calls=0;
 const fn=fake(async(url,init)=>{
  calls++;
  if(init.method==='POST')return {status:409,ok:false};
  return {status:200,ok:true,json:async()=>({success:true,
   result:{status:'running',params:JSON.stringify({batchId:'002',manifest,manifestDigest})}})};
 });
 assert.equal((await fn(request)).status,'already-exists');
 assert.equal(calls,2);
});
test('duplicate instance with unrelated batch content is refused',async()=>{
 let calls=0;
 const fn=fake(async(_,init)=>{
  calls++;
  return init.method==='POST'?{status:409,ok:false}:{status:200,ok:true,
   json:async()=>({success:true,result:{status:'complete',
    params:JSON.stringify({batchId:'002',manifest,manifestDigest:'0'.repeat(64)})}})};
 });
 await assert.rejects(fn(request),/differs/);
 assert.equal(calls,2);
});
test('HTTP or response receipt mismatch never reports submitted',async()=>{
 const denied=fake(async()=>({status:403,ok:false}));
 await assert.rejects(denied(request),/not accepted/);
 const malformed=fake(async()=>({status:200,ok:true,json:async()=>({
  success:true,result:{...ack.result,id:'another-instance'}})}));
 await assert.rejects(malformed(request),/receipt invalid/);
});
