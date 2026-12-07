import test from 'node:test';
import assert from 'node:assert/strict';
import {awaitFreshVerification,recheckFreshVerification} from './verification-acceptance-loop.mjs';
const base='d2486b2cd3b26e17419c1e59a21d6b9cbe0398b4';
const sha='a'.repeat(40);
const approved={batchId:'998',client:'mike',policy:{additionalSpend:0,productionAllowed:false,noLiveCustomerDataWrites:true,stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,autonomousExecutionRequired:true},tasks:[{position:1,objective:'Synthetic',acceptance:'Isolated fixture',dependsOn:[],execution:{mode:'verify-only',base,suite:'notification-healthy'}}]};
const request={kind:'alpha-v2-verify-only',batchId:'998',client:'mike',position:1,base,suite:'notification-healthy',nonce:'b'.repeat(32)};
const receipt={...request,sha,runId:123,state:'passed'};
function fixture(){
 const seen=[];
 const step={do:async(name,config,fn)=>{seen.push(name);return fn()},sleep:async()=>seen.push('sleep')};
 let polls=0;
 const submit=async()=>({sha,request});
 const poll=async()=>{polls++;return polls===1?{state:'pending'}:{state:'passed',receipt}};
 return {step,seen,submit,poll};
}
test('first poll pending then independently passed, with one durable submission',async()=>{
 const f=fixture();const r=await awaitFreshVerification({approved,position:1,...f});
 assert.equal(r.runId,123);
 assert.equal(f.seen.filter(x=>x.endsWith('-submit')).length,1);
 assert.equal(f.seen.filter(x=>x==='sleep').length,1);
});
test('recover original verified run without republishing',async()=>{
 const f=fixture();const poll=async()=>({state:'passed',receipt});
 const r=await recheckFreshVerification({approved,position:1,step:f.step,poll,receipt});
 assert.equal(r.runId,123);
 assert.equal(f.seen.some(x=>x.endsWith('-submit')),false);
});
test('reject wrong position before submission',async()=>{
 const f=fixture();await assert.rejects(awaitFreshVerification({approved,position:2,...f}),/Untrusted verification submission|position/);
});
test('fail closed on changed request commit',async()=>{
 const f=fixture();await assert.rejects(awaitFreshVerification({approved,position:1,step:f.step,submit:f.submit,poll:async()=>({state:'passed',receipt:{...receipt,sha:'c'.repeat(40)}})}),/differs from pinned request/);
});
test('fail closed on stale recovery run',async()=>{
 const f=fixture();await assert.rejects(recheckFreshVerification({approved,position:1,step:f.step,poll:async()=>({state:'passed',receipt:{...receipt,runId:456}}),receipt}),/changed/);
});
test('reject failed acceptance instead of marking task verified',async()=>{
 const f=fixture();await assert.rejects(awaitFreshVerification({approved,position:1,step:f.step,submit:f.submit,poll:async()=>({state:'failed'})}),/verification failed/);
});
