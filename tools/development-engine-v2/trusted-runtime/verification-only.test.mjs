import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyPinnedSource} from './verification-only.mjs';
function fixture(){
 const base='a'.repeat(40);
 const approved={batchId:'synthetic',tasks:[{position:1,execution:{mode:'verify-only',base,suite:'notification-healthy'}}]};
 return {approved,position:1,readSource:async()=>({sha:base}),accept:async r=>({...r,state:'passed',runId:1}),recheck:async(id,r)=>({...r,state:'passed',runId:id})};
}
test('pinned source can be verified without publication',async()=>{const f=fixture();assert.equal((await verifyPinnedSource(f)).sha,f.approved.tasks[0].execution.base)});
test('reject mismatched source',async()=>{const f=fixture();f.readSource=async()=>({sha:'b'.repeat(40)});await assert.rejects(verifyPinnedSource(f),/Source mismatch/)});
test('reject failed acceptance',async()=>{const f=fixture();f.accept=async()=>({state:'failed'});await assert.rejects(verifyPinnedSource(f),/Acceptance mismatch/)});
test('reject changed independent evidence',async()=>{const f=fixture();f.recheck=async(id,r)=>({...r,state:'passed',runId:id+1});await assert.rejects(verifyPinnedSource(f),/Independent evidence mismatch/)});
test('reject unapproved suite',async()=>{const f=fixture();f.approved.tasks[0].execution.suite='arbitrary';await assert.rejects(verifyPinnedSource(f),/Invalid verification approval/)});
