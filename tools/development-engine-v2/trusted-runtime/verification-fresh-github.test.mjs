import test from 'node:test';
import assert from 'node:assert/strict';
import {freshVerificationGitHub} from './verification-fresh-github.mjs';
import {makeFreshVerificationRequest} from './verification-fresh-request.mjs';
const base='d2486b2cd3b26e17419c1e59a21d6b9cbe0398b4';
const sha='a'.repeat(40);
const auditedWorkflow='c'.repeat(40);
const approved={batchId:'998',client:'mike',policy:{additionalSpend:0,productionAllowed:false,noLiveCustomerDataWrites:true,stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,autonomousExecutionRequired:true},tasks:[{position:1,dependsOn:[],objective:'Synthetic verification',acceptance:'Test pinning',execution:{mode:'verify-only',base,suite:'notification-healthy'}}]};
const request=makeFreshVerificationRequest(approved,1,'b'.repeat(32));
function fixture(){
 const stored=structuredClone(request);
 const run={id:123,head_sha:sha,head_branch:'dev/development-engine-v2-results',path:'.github/workflows/alpha-v2-verification-acceptance.yml',repository:{full_name:'AlphaActivities/aksarbenlocksmiths'},event:'push',status:'completed',conclusion:'success'};
 const jobs={total_count:1,jobs:[{name:'verification',status:'completed',conclusion:'success',steps:['Authorize independently registered verification request','Build pinned isolated preview','Run approved notification scenario'].map(name=>({name,status:'completed',conclusion:'success'}))}]};
 const workflowSource={sha:auditedWorkflow,path:'.github/workflows/alpha-v2-verification-acceptance.yml'};
 const adapter=freshVerificationGitHub({approved,publish:async()=>({sha}),readRequest:async()=>stored,readRun:async()=>run,readJobs:async()=>jobs,readWorkflow:async()=>workflowSource,approvedWorkflowBlob:auditedWorkflow});
 return {stored,run,jobs,workflowSource,adapter};
}
test('read back exact fresh request and verify matching independent GitHub run',async()=>{
 const {adapter}=fixture();assert.equal((await adapter.submit(request)).sha,sha);
 const result=await adapter.verify({sha,request,runId:123});assert.equal(result.receipt.runId,123);assert.equal(result.receipt.base,base);
});
test('reject tampered request after publication',async()=>{const f=fixture();f.stored.nonce='c'.repeat(32);await assert.rejects(f.adapter.submit(request),/changed after submission/)});
test('reject different run commit',async()=>{const f=fixture();f.run.head_sha='f'.repeat(40);await assert.rejects(f.adapter.verify({sha,request,runId:123}),/run identity mismatch/)});
test('reject unrelated workflow',async()=>{const f=fixture();f.run.path='.github/workflows/other.yml';await assert.rejects(f.adapter.verify({sha,request,runId:123}),/run identity mismatch/)});
test('reject absent independently authorized test step',async()=>{const f=fixture();f.jobs.jobs[0].steps.shift();await assert.rejects(f.adapter.verify({sha,request,runId:123}),/steps incomplete/)});
test('reject wrong scenario',async()=>{const f=fixture();await assert.rejects(f.adapter.verify({sha,request:{...request,suite:'notification-denied'},runId:123}),/trusted approval/)});

test('reject workflow whose audited source hash differs',async()=>{const f=fixture();f.workflowSource.sha='e'.repeat(40);await assert.rejects(f.adapter.verify({sha,request,runId:123}),/Unapproved fresh verification workflow code/)});
test('reject a reader with no independently pinned workflow code',()=>{const f=fixture();assert.throws(()=>freshVerificationGitHub({approved,publish:async()=>({sha}),readRequest:async()=>request,readRun:async()=>f.run,readJobs:async()=>f.jobs,readWorkflow:async()=>f.workflowSource}),/Missing authenticated GitHub acceptance port/)});
