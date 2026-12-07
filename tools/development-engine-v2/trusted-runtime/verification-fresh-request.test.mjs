import test from 'node:test';
import assert from 'node:assert/strict';
import {makeFreshVerificationRequest,validateFreshVerificationRequest} from './verification-fresh-request.mjs';
const base='d2486b2cd3b26e17419c1e59a21d6b9cbe0398b4';
const policy={additionalSpend:0,productionAllowed:false,noLiveCustomerDataWrites:true,stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,autonomousExecutionRequired:true};
const approved={batchId:'998',client:'mike',policy,tasks:[{position:1,dependsOn:[],objective:'Synthetic verification',acceptance:'Verify five browser states without publication',execution:{mode:'verify-only',base,suite:'notification-healthy'}}]};
const nonce='a'.repeat(32);
test('a new request is pinned to the independently supplied approval',()=>{
 const req=makeFreshVerificationRequest(approved,1,nonce);
 assert.equal(req.kind,'alpha-v2-verify-only');
 assert.equal(req.base,base);
 assert.deepEqual(validateFreshVerificationRequest(req,approved),req);
});
test('reject unapproved source revision',()=>{
 const req=makeFreshVerificationRequest(approved,1,nonce);
 assert.throws(()=>validateFreshVerificationRequest({...req,base:'b'.repeat(40)},approved),/trusted approval/);
});
test('reject an unapproved scenario',()=>{
 const req=makeFreshVerificationRequest(approved,1,nonce);
 assert.throws(()=>validateFreshVerificationRequest({...req,suite:'notification-denied'},approved),/trusted approval/);
});
test('reject nonces with insufficient entropy or incorrect format',()=>{
 assert.throws(()=>makeFreshVerificationRequest(approved,1,'short'),/Invalid fresh verification request/);
});
test('reject caller supplied approval or arbitrary extra keys',()=>{
 const req=makeFreshVerificationRequest(approved,1,nonce);
 assert.throws(()=>validateFreshVerificationRequest({...req,approved},approved),/Invalid fresh verification request/);
});
test('reject non-verification execution approvals',()=>{
 const plan=structuredClone(approved);
 plan.tasks[0].execution={mode:'approved-edits',base,edits:[]};
 assert.throws(()=>validateFreshVerificationRequest(makeFreshVerificationRequest(approved,1,nonce),plan),/trusted approval/);
});
