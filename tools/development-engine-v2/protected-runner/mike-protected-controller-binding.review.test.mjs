import test from 'node:test';
import assert from 'node:assert/strict';
import {plan,h} from '../mike-github-route-fixture.review.mjs';
import {prepareProtectedStorageOperationReview,protectedPins} from './mike-protected-controller-binding.review.mjs';
import {makeProtectedOperationBrokerReview} from './mike-protected-operation-broker.review.mjs';
const pl=plan(),data=JSON.parse(pl.canonical),reviewedSha='a'.repeat(40);
const runtime={mode:'disposable-protected-controller-binding-review-only',...protectedPins,workflowSha:reviewedSha,sourceSha:reviewedSha,runAttempt:'1',event:'workflow_dispatch',refProtected:true,runId:'123',checkRunId:'456',jobId:'789',approvalDigest:h('a'),dispatchDigest:h('b')};
function args(phase='before',width=390){
 const r=data.releases[phase],op=data.ops.find(x=>x.kind==='capture-phase'&&x.phase===phase);
 const capture={planDigest:pl.digest,captureOperationDigest:op.digest,captureLedgerSlot:op.slot,phase,width,height:1000,version:r.version,commit:r.commit,releaseDigest:r.releaseDigest,manifestDigest:r.manifestDigest,sha256:h('f'),length:1000,proofDigest:h('c')};
 return {plan:pl,phase,width,capture,operation:'write',runtime,reviewedSha,verifyCapture:async()=>true,verifyRuntime:async()=>true};
}
function closure(write){return {status:'independent-operation-success',planDigest:pl.digest,slot:write.operation.descriptor.ledgerSlot,operationDigest:write.operation.digest,proofDigest:h('9')}}
test('six captures map to twelve separately scoped, late-bound broker policies',async()=>{
 const slots=[],digests=[];
 for(const phase of ['before','after'])for(const width of [390,820,1440]){
  const a=args(phase,width),w=await prepareProtectedStorageOperationReview(a),r=await prepareProtectedStorageOperationReview({...a,operation:'readback',priorWriteTerminal:closure(w),verifyPriorTerminal:async()=>true});
  for(const x of [w,r]){assert.equal(x.executionAuthorized,false);assert.equal(x.policy.operations.length,1);assert.equal(x.policy.subject,protectedPins.subject);slots.push(x.operation.descriptor.ledgerSlot);digests.push(x.policy.operations[0].descriptorDigest)}
  assert.equal(w.operation.descriptor.key,r.operation.descriptor.key);assert.notEqual(w.operation.digest,r.operation.digest);
 }
 assert.equal(new Set(slots).size,12);assert.equal(new Set(digests).size,12);
});
test('constructed policy passes exact existing broker policy contract without requesting credentials or effects',async()=>{
 const x=await prepareProtectedStorageOperationReview(args());let factories=0;
 const unused=async()=>{throw Error('unexpected effect')};
 const broker=makeProtectedOperationBrokerReview({policy:x.policy,verifierFactory:p=>{factories++;assert.equal(p.repository_id,protectedPins.repositoryId);assert.equal(p.environment_node_id,protectedPins.environmentNodeId);assert.equal(p.aud,'urn:alpha-v2:mike:8019:'+data.nonce+':'+x.operation.digest);return ()=>null},readVerifiedAuthority:unused,readVerifiedGitHub:unused,claimAndObserveLease:unused,readObservedLease:async()=>false,mediateFixture:unused});
 assert.equal(factories,1);
 const q=await broker({token:'fixture',request:{operationDigest:x.operation.digest,runNonce:data.nonce}});assert.equal(q.state,'denied');assert.equal(q.executionAuthorized,false);
});
for(const [k,v] of [['repositoryId','999'],['environmentId','999'],['environmentNodeId','foreign'],['subject','foreign'],['workflowId','999'],['ownerId','999'],['runAttempt','2'],['refProtected',false],['event','push'],['workflowSha','b'.repeat(40)]])
 test('wrong '+k+' rejected',()=>assert.rejects(prepareProtectedStorageOperationReview({...args(),runtime:{...runtime,[k]:v}})));
test('inert bootstrap cannot be chosen as reviewed controller revision',()=>assert.rejects(prepareProtectedStorageOperationReview({...args(),reviewedSha:'37663b2cf4d473aa21ceecd227bca1818e47df8e',runtime:{...runtime,workflowSha:'37663b2cf4d473aa21ceecd227bca1818e47df8e',sourceSha:'37663b2cf4d473aa21ceecd227bca1818e47df8e'}})));
test('independent runtime read denied',()=>assert.rejects(prepareProtectedStorageOperationReview({...args(),verifyRuntime:async()=>false})));
test('capture verification denied',()=>assert.rejects(prepareProtectedStorageOperationReview({...args(),verifyCapture:async()=>false})));
test('read before independently verified write terminal denied',()=>assert.rejects(prepareProtectedStorageOperationReview({...args(),operation:'readback'})));
test('unrelated terminal, rejected terminal verifier and wrong phase rejected',async()=>{
 const a=args(),w=await prepareProtectedStorageOperationReview(a),t=closure(w);
 await assert.rejects(prepareProtectedStorageOperationReview({...a,operation:'readback',priorWriteTerminal:{...t,slot:t.slot+1},verifyPriorTerminal:async()=>true}));
 await assert.rejects(prepareProtectedStorageOperationReview({...a,operation:'readback',priorWriteTerminal:t,verifyPriorTerminal:async()=>false}));
 await assert.rejects(prepareProtectedStorageOperationReview({...args('after'),operation:'readback',priorWriteTerminal:t,verifyPriorTerminal:async()=>true}));
});
