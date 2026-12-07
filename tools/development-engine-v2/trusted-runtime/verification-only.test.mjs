import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyPinnedSource} from './verification-only.mjs';
const base='d2486b2cd3b26e17419c1e59a21d6b9cbe0398b4';
function fixture(){
 const approved={batchId:'002',tasks:[{position:1,execution:{mode:'verify-only',base,suite:'notification-healthy'}}]};
 const request={batchId:'002',position:1,base,suite:'notification-healthy'};
 const proof={...request,runId:47812843126,sha:'a'.repeat(40),nonce:'b'.repeat(32),state:'passed',repository:'AlphaActivities/aksarbenlocksmiths',branch:'dev/development-engine-v2-results',workflow:'.github/workflows/alpha-v2-verification-acceptance.yml',headSha:'a'.repeat(40),event:'push',status:'completed',conclusion:'success',candidateBase:base,passedSuites:['notification-healthy','notification-pending-worker','notification-denied','notification-unsupported','notification-push-disabled'],widths:[390,820,1440]};
 return {approved,position:1,readSource:async()=>({sha:base}),accept:async()=>({...request,state:'passed',runId:proof.runId,sha:proof.sha,nonce:proof.nonce}),recheck:async()=>({...proof})};
}
test('pinned source can be verified without publication',async()=>{const f=fixture();assert.equal((await verifyPinnedSource(f)).sha,base)});
test('reject mismatched source',async()=>{const f=fixture();f.readSource=async()=>({sha:'b'.repeat(40)});await assert.rejects(verifyPinnedSource(f),/Source mismatch/)});
test('reject failed acceptance',async()=>{const f=fixture();f.accept=async()=>({state:'failed'});await assert.rejects(verifyPinnedSource(f),/Acceptance mismatch/)});
test('reject changed independent evidence',async()=>{const f=fixture();const prior=f.recheck;f.recheck=async(id,req)=>({...await prior(id,req),runId:id+1});await assert.rejects(verifyPinnedSource(f),/Independent evidence mismatch/)});
test('reject unapproved suite',async()=>{const f=fixture();f.approved.tasks[0].execution.suite='arbitrary';await assert.rejects(verifyPinnedSource(f),/Invalid verification approval/)});
test('reject unrelated GitHub workflow',async()=>{const f=fixture();f.recheck=async()=>({...awaitFixtureProof(),workflow:'other.yml'});await assert.rejects(verifyPinnedSource(f),/Independent evidence mismatch/)});
test('reject unrelated source revision in evidence',async()=>{const f=fixture();f.recheck=async()=>({...awaitFixtureProof(),candidateBase:'a'.repeat(40)});await assert.rejects(verifyPinnedSource(f),/Independent evidence mismatch/)});
test('reject missing tested scenario',async()=>{const f=fixture();f.recheck=async()=>({...awaitFixtureProof(),passedSuites:['notification-denied']});await assert.rejects(verifyPinnedSource(f),/Independent evidence mismatch/)});
function awaitFixtureProof(){return {batchId:'002',position:1,base,suite:'notification-healthy',runId:47812843126,sha:'a'.repeat(40),nonce:'b'.repeat(32),state:'passed',repository:'AlphaActivities/aksarbenlocksmiths',branch:'dev/development-engine-v2-results',workflow:'.github/workflows/alpha-v2-verification-acceptance.yml',headSha:'a'.repeat(40),event:'push',status:'completed',conclusion:'success',candidateBase:base,passedSuites:['notification-healthy','notification-pending-worker','notification-denied','notification-unsupported','notification-push-disabled'],widths:[390,820,1440]};}
