import {validateIntake} from '../dynamic-intake.mjs';
const SHA=/^[a-f0-9]{40}$/;
const NONCE=/^[a-f0-9]{32}$/;
const SUITES=new Set(['notification-healthy','notification-pending-worker','notification-denied','notification-unsupported','notification-push-disabled']);
const keys='base,batchId,client,kind,nonce,position,suite';
export function validateFreshVerificationRequest(request,approved){
 validateIntake(approved,approved);
 if(!request||Object.keys(request).sort().join(',')!==keys||request.kind!=='alpha-v2-verify-only'||
  request.batchId!==approved.batchId||request.client!==approved.client||
  !Number.isInteger(request.position)||request.position<1||
  !SHA.test(request.base??'')||!NONCE.test(request.nonce??'')||
  !SUITES.has(request.suite))throw Error('Invalid fresh verification request');
 const plan=approved.tasks[request.position-1]?.execution;
 if(!plan||plan.mode!=='verify-only'||Object.keys(plan).sort().join(',')!=='base,mode,suite'||
  request.base!==plan.base||request.suite!==plan.suite)
  throw Error('Fresh verification differs from trusted approval');
 return request;
}
export function makeFreshVerificationRequest(approved,position,nonce){
 const plan=approved?.tasks?.[position-1]?.execution;
 return validateFreshVerificationRequest({
  kind:'alpha-v2-verify-only',batchId:approved.batchId,client:approved.client,
  position,base:plan?.base,suite:plan?.suite,nonce
 },approved);
}
// The authenticated GitHub runner must resolve approved independently.
// Never supply an approval manifest from the request itself.
