import test from 'node:test';
import assert from 'node:assert/strict';
import {runDynamicAssignment} from './dynamic-assignment.mjs';
const base='a'.repeat(40),path='src/admin/Settings.tsx';
function fixture(){const calls=[];let active=false;const approved={batchId:'998',client:'mike',policy:{additionalSpend:0,productionAllowed:false,noLiveCustomerDataWrites:true,stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,autonomousExecutionRequired:true},tasks:[{position:1,objective:'Repair',acceptance:'Verified',dependsOn:[],execution:{mode:'approved-edits',base,edits:[{path,before:'old',after:'new'}]}}]};return {calls,manifest:structuredClone(approved),approved,position:1,queue:{claimExpected:async()=>({position:1}),finish:async()=>{calls.push('finish')}},step:{async sleep(name){assert.equal(active,false);calls.push(name)},async do(name,options,fn){assert.equal(active,false);assert.equal(options.retries.limit,0);calls.push(name);active=true;try{return await fn()}finally{active=false}}},transport:{submit:async({digest})=>({digest,base,position:1,sha:'b'.repeat(40)}),poll:async(request)=>({state:'passed',receipt:{...request,passed:true,runId:1,widths:[390,820,1440],notificationsPassed:true,evidence:'fixture'}})},ports:{readDevelopment:async()=>({sha:base,files:{[path]:'old','src/admin/admin.css':'css'}}),propose:async()=>({base,edits:[{path,before:'old',after:'new'}]}),publishAccepted:async({receipt})=>{calls.push('publish');return {verified:true,digest:receipt.digest,sha:'c'.repeat(40)}}}}}
test('ordered verified execution',async()=>{const f=fixture();assert.equal((await runDynamicAssignment(f)).status,'verified');assert.deepEqual(f.calls,['batch-998-position-1-claim','batch-998-position-1-source','batch-998-position-1-proposal','dynamic-998-1-before-submit','dynamic-998-1-submit','dynamic-998-1-wait-0','dynamic-998-1-poll-0','batch-998-position-1-publish','publish','batch-998-position-1-finish','finish'])});
for(const [name,change] of Object.entries({unapproved:f=>f.manifest.tasks[0].objective='other',unavailable:f=>f.queue.claimExpected=async()=>null,source:f=>f.ports.readDevelopment=async()=>{throw Error('source')},proposal:f=>f.ports.propose=async()=>{throw Error('proposal')},acceptance:f=>f.transport.poll=async()=>({state:'failed'})})){test('stop before publish '+name,async()=>{const f=fixture();change(f);await assert.rejects(runDynamicAssignment(f));assert.ok(!f.calls.includes('publish'));assert.ok(!f.calls.includes('finish'))})}
test('unverified publication cannot finish',async()=>{const f=fixture();f.ports.publishAccepted=async()=>({verified:false});await assert.rejects(runDynamicAssignment(f));assert.ok(!f.calls.includes('finish'))});
test('wrong publication digest cannot finish',async()=>{const f=fixture();f.ports.publishAccepted=async()=>({verified:true,digest:'wrong',sha:base});await assert.rejects(runDynamicAssignment(f));assert.ok(!f.calls.includes('finish'))});

function recoveryFixture(){
 const f=fixture(), saved={runId:1,requestSha:'b'.repeat(40),base,sha:'b'.repeat(40),digest:'d'.repeat(64)};
 f.queue.claimExpected=async()=>null;f.queue.readVerified=async()=>saved;
 f.transport.submit=async()=>{throw Error('Duplicate submit')};
 f.ports.readDevelopment=async()=>{throw Error('Duplicate source read')};
 f.ports.propose=async()=>{throw Error('Duplicate proposal')};
 f.ports.publishAccepted=async()=>{throw Error('Duplicate publication')};
 f.queue.finish=async()=>{throw Error('Duplicate finish')};
 return {f,saved};
}
test('recover verified assignment without repeating writes',async()=>{
 const {f,saved}=recoveryFixture();
 assert.deepEqual(await runDynamicAssignment(f),{status:'verified',position:1,sha:saved.sha});
 assert.deepEqual(f.calls,['batch-998-position-1-claim','batch-998-position-1-read-verified','batch-998-position-1-recheck-verified']);
});
for(const [name,change] of Object.entries({
 missing:({f})=>f.queue.readVerified=async()=>null,
 malformed:({saved})=>saved.digest='invalid',
 wrongRun:({saved})=>saved.runId=2,
 pending:({f})=>f.transport.poll=async()=>({state:'pending'}),
 failed:({f})=>f.transport.poll=async()=>({state:'failed'}),
 wrongPublication:({saved})=>saved.sha='c'.repeat(40),
 missingStaging:({f})=>f.ports.publishStaging=async()=>{}
})){test('reject recovery '+name,async()=>{const x=recoveryFixture();change(x);await assert.rejects(runDynamicAssignment(x.f))})}
test('recover staging only with independent matching receipt',async()=>{
 const {f,saved}=recoveryFixture();saved.staging={state:'verified',sha:'e'.repeat(40)};
 f.ports.publishStaging=async()=>{throw Error('Duplicate staging')};
 f.ports.awaitStaging=async()=>{throw Error('Duplicate staging wait')};
 f.ports.readStagingReceipt=async()=>saved.staging;
 assert.equal((await runDynamicAssignment(f)).sha,saved.staging.sha);
 f.ports.readStagingReceipt=async()=>({state:'verified',sha:base});
 await assert.rejects(runDynamicAssignment(f));
});

test('two consecutive isolated batch lifecycles preserve separate receipts',async()=>{
 const receipts=new Map();
 for(const batchId of ['907','908']){
  const f=fixture();
  f.approved.batchId=batchId; f.manifest.batchId=batchId;
  f.ports.publishAccepted=async({receipt})=>({verified:true,digest:receipt.digest,sha:receipt.sha});
  f.queue.finish=async(claim,result)=>{
   assert.equal(claim.position,1); assert.equal(result.status,'verified');
   assert.ok(!receipts.has(batchId)); receipts.set(batchId,JSON.parse(result.evidence));
  };
  assert.equal((await runDynamicAssignment(f)).status,'verified');
  assert.ok(receipts.has(batchId));
 }
 assert.equal(receipts.size,2);
 for(const receipt of receipts.values()){
  assert.equal(receipt.requestSha,receipt.sha);
  assert.match(receipt.digest,/^[a-f0-9]{64}$/);
  assert.equal(receipt.runId,1);
  assert.equal(receipt.staging,undefined);
 }
});
