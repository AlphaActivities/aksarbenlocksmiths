import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveBrowserVerification} from './browser-registered-verification.mjs';
import {makeFreshVerificationRequest} from './trusted-runtime/verification-fresh-request.mjs';
const base='d2486b2cd3b26e17419c1e59a21d6b9cbe0398b4';
const approved={batchId:'998',client:'mike',policy:{additionalSpend:0,productionAllowed:false,noLiveCustomerDataWrites:true,stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,autonomousExecutionRequired:true},tasks:[{position:1,dependsOn:[],objective:'Synthetic verification',acceptance:'Accept independent browser fixture',execution:{mode:'verify-only',base,suite:'notification-healthy'}}]};
const read=async()=>({manifest:approved,commit:'a'.repeat(40)});
const request=makeFreshVerificationRequest(approved,1,'b'.repeat(32));
test('fresh request requires independently resolved signed approval',async()=>{
 const result=await resolveBrowserVerification(request,'pinned-checkout',read);
 assert.equal(result.base,base);
 assert.equal(result.suite,'healthy');
});
test('reject unapproved suite from request',async()=>{
 await assert.rejects(resolveBrowserVerification({...request,suite:'notification-denied'},'pinned-checkout',read),/trusted approval/);
});
test('reject unapproved source',async()=>{
 await assert.rejects(resolveBrowserVerification({...request,base:'c'.repeat(40)},'pinned-checkout',read),/trusted approval/);
});
test('preserve Batch 002 release gate even for a valid verification request',async()=>{
 const manifest={...approved,batchId:'002'};
 const requested=makeFreshVerificationRequest(manifest,1,'b'.repeat(32));
 await assert.rejects(resolveBrowserVerification(requested,'pinned-checkout',async()=>({manifest,commit:'a'.repeat(40)})),/Batch 002/);
});
