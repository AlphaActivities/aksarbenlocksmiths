import test from 'node:test';
import assert from 'node:assert/strict';
import {runDynamicAssignment} from './dynamic-assignment.mjs';
const base='d2486b2cd3b26e17419c1e59a21d6b9cbe0398b4';
function fixture(){
 const approved={batchId:'998',client:'mike',policy:{additionalSpend:0,productionAllowed:false,noLiveCustomerDataWrites:true,stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,autonomousExecutionRequired:true},tasks:[{position:1,objective:'Synthetic verification',acceptance:'Pinned fixture',dependsOn:[],execution:{mode:'verify-only',base,suite:'notification-healthy'}}]};
 const proof={batchId:'998',position:1,base,suite:'notification-healthy',runId:47814107875,sha:'a'.repeat(40),nonce:'b'.repeat(32),state:'passed',repository:'AlphaActivities/aksarbenlocksmiths',branch:'dev/development-engine-v2-results',workflow:'.github/workflows/alpha-v2-verification-acceptance.yml',headSha:'a'.repeat(40),event:'push',status:'completed',conclusion:'success',candidateBase:base,passedSuites:['notification-healthy'],widths:[390,820,1440]};
 const writes=[];
 const forbidden=()=>{throw Error('Publication forbidden')};
 const input={manifest:structuredClone(approved),approved,position:1,queue:{claimExpected:async()=>({position:1}),finish:async(c,r)=>writes.push(r)},ports:{propose:forbidden,publishAccepted:forbidden,publishStaging:forbidden,verification:{readSource:async()=>({sha:base}),accept:async()=>proof,recheck:async()=>proof}},step:{do:async(n,o,fn)=>fn()}};
 return {input,writes,proof};
}
test('verification finishes without publishing',async()=>{const {input,writes}=fixture();assert.equal((await runDynamicAssignment(input)).sha,base);assert.equal(writes[0].status,'verified')});
test('recover receipt without another write',async()=>{const {input,writes,proof}=fixture();input.queue.claimExpected=async()=>null;input.queue.readVerified=async()=>({kind:'verification-only',base,receipt:proof});assert.equal((await runDynamicAssignment(input)).status,'verified');assert.equal(writes.length,0)});
test('failed proof blocks assignment',async()=>{const {input,writes}=fixture();input.ports.verification.recheck=async()=>null;assert.equal((await runDynamicAssignment(input)).status,'blocked');assert.equal(writes[0].status,'blocked')});
test('missing transport fails before claim',async()=>{const {input}=fixture();delete input.ports.verification;input.queue.claimExpected=()=>{throw Error('Unexpected claim')};await assert.rejects(runDynamicAssignment(input),/Verification route unavailable/)});

test('a deadline does not forge a terminal blocked receipt',async()=>{const {input,writes}=fixture();input.ports.verification.accept=async()=>{throw Error('Fresh verification deadline exceeded')};await assert.rejects(runDynamicAssignment(input),/deadline exceeded/);assert.equal(writes.length,0)});
test('an uncertain GitHub commit does not forge a blocked receipt',async()=>{const {input,writes}=fixture();input.ports.verification.accept=async()=>{throw Error('Quarantine request publication uncertain')};await assert.rejects(runDynamicAssignment(input),/publication uncertain/);assert.equal(writes.length,0)});
