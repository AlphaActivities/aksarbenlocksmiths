import test from 'node:test';
import assert from 'node:assert/strict';
import {reconcileRecoveryLaunch as run} from './mike-recovery-launch-adapter.review.mjs';
const input={assignmentId:'8019',originalInstance:'original',originalManifest:'a'.repeat(64),grantDigest:'b'.repeat(64)};
const instanceId='alpha-v2-recovery-8019-'+input.grantDigest;
function fixture(){
 let found=false, creates=0, used=false;
 const claim={assignmentId:'8019',instanceId,state:'claimed'};
 const deps={consumeIntent:async()=>({acquired:!used&&(used=true),instanceId,grantDigest:input.grantDigest}),verifyAuthorization:async()=>{},claim:async()=>claim,lookup:async()=>found?{status:'found',instanceId,grantDigest:input.grantDigest,assignmentId:'8019'}:{status:'not_found'},createUnique:async()=>{creates++;found=true},confirm:async x=>x};
 return {deps,claim,count:()=>creates,found:()=>{found=true}};
}
test('new launch',async()=>{const f=fixture();assert.equal((await run(input,f.deps)).instanceId,instanceId);assert.equal(f.count(),1)});
test('lost response',async()=>{const f=fixture();const create=f.deps.createUnique;f.deps.createUnique=async()=>{await create();throw Error('timeout')};await run(input,f.deps);assert.equal(f.count(),1)});
test('unresolved timeout',async()=>{const f=fixture();f.deps.createUnique=async()=>{throw Error('timeout')};await assert.rejects(run(input,f.deps),/reconciliation required/)});
test('existing instance',async()=>{const f=fixture();f.found();await run(input,f.deps);assert.equal(f.count(),0)});
test('invalid assignment',async()=>{const f=fixture();await assert.rejects(run({...input,assignmentId:'8020'},f.deps),/Invalid recovery identity/);assert.equal(f.count(),0)});
test('expired authorization',async()=>{const f=fixture();f.deps.verifyAuthorization=async()=>{throw Error('expired')};await assert.rejects(run(input,f.deps),/expired/);assert.equal(f.count(),0)});
test('sequential retry avoids duplicate',async()=>{const f=fixture();await run(input,f.deps);await run(input,f.deps);assert.equal(f.count(),1)});
test('conflicting claim',async()=>{const f=fixture();f.claim.instanceId='other';await assert.rejects(run(input,f.deps),/Conflicting recovery claim/);assert.equal(f.count(),0)});

test('missing provider after ambiguous launch never creates again',async()=>{const f=fixture();let calls=0;f.deps.createUnique=async()=>{calls++;throw Error('timeout')};await assert.rejects(run(input,f.deps));await assert.rejects(run(input,f.deps));assert.equal(calls,1)});
test('concurrent orchestration creates at most once',async()=>{const f=fixture();await Promise.allSettled([run(input,f.deps),run(input,f.deps)]);assert.equal(f.count(),1)});
test('invalid permit fails closed',async()=>{const f=fixture();f.deps.consumeIntent=async()=>({acquired:true,instanceId:'wrong',grantDigest:input.grantDigest});await assert.rejects(run(input,f.deps),/Invalid launch permit/);assert.equal(f.count(),0)});
