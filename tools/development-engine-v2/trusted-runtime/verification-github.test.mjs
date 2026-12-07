import test from 'node:test';
import assert from 'node:assert/strict';
import {Buffer} from 'node:buffer';
import {verifiedRecoveryRunReader} from './verification-github.mjs';
const base='d2486b2cd3b26e17419c1e59a21d6b9cbe0398b4';
const workflow='.github/workflows/alpha-v2-verification-recovery.yml';
const ref='ff4cec9a5924ee10f4d66997ab22ffdaa0299b83';
const requestData={batchId:'998',position:1,base,suite:'notification-healthy'};
function fixture(){
 const run={id:47814107875,head_sha:ref,head_branch:'review/alpha-v2-verification-route',path:workflow,repository:{full_name:'AlphaActivities/aksarbenlocksmiths'},event:'push',status:'completed',conclusion:'success'};
 const jobs={total_count:1,jobs:[{name:'verification',status:'completed',conclusion:'success',steps:['Run verification contract tests','Build existing preview source','Run recovered acceptance without application publication'].map(name=>({name,status:'completed',conclusion:'success'}))}]};
 const yaml='ref: '+base+'\nfor scenario in healthy pending-worker denied unsupported push-disabled; do\nassignment011-repair-acceptance.mjs .candidate 9\n';
 const file={type:'file',encoding:'base64',sha:'7ffc9866994fc2ae6c355331292f7658d60970fb',content:Buffer.from(yaml).toString('base64')};
 const req=async url=>url.includes('/actions/runs/47814107875/jobs')?jobs:url.endsWith('/actions/runs/47814107875')?run:url.includes('/contents/')?file:null;
 return {run,jobs,file,req};
}
test('independent run proof is bound to request',async()=>{const f=fixture();const receipt=await verifiedRecoveryRunReader(f.req)(47814107875,requestData);assert.equal(receipt.runId,47814107875);assert.equal(receipt.base,base);assert.equal(receipt.suite,'notification-healthy')});
test('reject unrelated GitHub repository',async()=>{const f=fixture();f.run.repository.full_name='other/repo';await assert.rejects(verifiedRecoveryRunReader(f.req)(47814107875,requestData),/identity mismatch/)});
test('reject missing browser acceptance step',async()=>{const f=fixture();f.jobs.jobs[0].steps.pop();await assert.rejects(verifiedRecoveryRunReader(f.req)(47814107875,requestData),/Missing recovery steps/)});
test('reject different pinned preview source',async()=>{const f=fixture();f.file.content=Buffer.from('ref: '+'b'.repeat(40)+'\nfor scenario in healthy pending-worker denied unsupported push-disabled; do\nassignment011-repair-acceptance.mjs .candidate 9').toString('base64');await assert.rejects(verifiedRecoveryRunReader(f.req)(47814107875,requestData),/scope mismatch/)});
test('reject unauthorized suite',async()=>{const f=fixture();await assert.rejects(verifiedRecoveryRunReader(f.req)(47814107875,{...requestData,suite:'other'}),/Unapproved verification request/)});

test('reject historical run replay for real batch 002',async()=>{const f=fixture();await assert.rejects(verifiedRecoveryRunReader(f.req)(47814107875,{...requestData,batchId:'002'}),/Unapproved verification request/)});
test('reject unrelated audited workflow blob',async()=>{const f=fixture();f.file.sha='a'.repeat(40);await assert.rejects(verifiedRecoveryRunReader(f.req)(47814107875,requestData),/Unapproved verification request|Pinned workflow unavailable/)})
