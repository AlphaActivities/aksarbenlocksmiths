import test from 'node:test';
import assert from 'node:assert/strict';
import {dynamicAcceptanceTransport} from './dynamic-acceptance-transport.mjs';
import {pilotCandidateDigest} from './pilot-ci-adapter.mjs';
async function fixture(){
 const approved={batchId:'998',client:'mike',policy:{additionalSpend:0,productionAllowed:false,noLiveCustomerDataWrites:true,stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,autonomousExecutionRequired:true},tasks:[{position:1,objective:'Repair',acceptance:'Verified',dependsOn:[]}]};
 const sha='b'.repeat(40),branch='qa/dynamic',workflowPath='.github/workflows/dynamic.yml';
 const envelope={kind:'alpha-v2-dynamic-test',batchId:'998',client:'mike',position:1,base:'a'.repeat(40),files:{'src/admin/Settings.tsx':'new'}};
 envelope.digest=await pilotCandidateDigest(envelope.files);
 const evidence={state:'complete',status:{context:'alpha-v2/dynamic-browser',creator:{login:'github-actions[bot]'},state:'success',target_url:'https://github.com/AlphaActivities/aksarbenlocksmiths/actions/runs/1',description:'Batch 998 position 1 passed'},run:{id:1,head_sha:sha,head_branch:branch,path:workflowPath,event:'push',status:'completed',conclusion:'success',repository:{full_name:'AlphaActivities/aksarbenlocksmiths'}}};
 const transport={publishRequest:async()=>({sha}),readRequest:async()=>structuredClone(envelope),readEvidence:async()=>evidence};
 return {envelope,transport,evidence,api:dynamicAcceptanceTransport({approved,transport,branch,workflowPath})};
}
test('submit and independently verify',async()=>{const f=await fixture();const r=await f.api.submit(f.envelope);assert.equal((await f.api.poll(r)).receipt.passed,true)});
test('pending evidence cannot pass',async()=>{const f=await fixture();const r=await f.api.submit(f.envelope);f.evidence.state='pending';assert.deepEqual(await f.api.poll(r),{state:'pending'})});
test('failed evidence rejected',async()=>{const f=await fixture();const r=await f.api.submit(f.envelope);f.evidence.state='failed';await assert.rejects(f.api.poll(r))});
test('wrong commit rejected',async()=>{const f=await fixture();const r=await f.api.submit(f.envelope);f.evidence.run.head_sha='c'.repeat(40);await assert.rejects(f.api.poll(r))});
test('invalid publication rejected',async()=>{const f=await fixture();f.transport.publishRequest=async()=>({sha:'bad'});await assert.rejects(f.api.submit(f.envelope))});
test('changed pinned request rejected',async()=>{const f=await fixture();const r=await f.api.submit(f.envelope);f.envelope.base='c'.repeat(40);await assert.rejects(f.api.poll(r))});
