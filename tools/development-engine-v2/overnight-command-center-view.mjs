import {evaluateOvernightTick,validateOvernightWindow} from './overnight-execution-window.mjs';

// Read only whitelisted status projection for the future owner Command Center.
// Deliberately excludes source code, leases, signatures, credentials, and
// raw customer information. It has no trigger/deploy capability.
export function projectOvernightCommandCenter({checkpoint,authorization,now}){
 const decision=evaluateOvernightTick({checkpoint,authorization,now});
 const {start,end}=validateOvernightWindow(checkpoint.window);
 const counts=checkpoint.tasks.reduce((out,task)=>{
  out[task.status]++;
  return out;
 },{queued:0,running:0,verified:0,retryable:0,blocked:0});
 const phase=decision.action==='complete'?'complete':
  decision.action==='pause'?'paused':decision.action==='reconcile'?'recovering':'eligible';
 return Object.freeze({
  batchId:checkpoint.batchId,
  phase,
  total:checkpoint.tasks.length,
  verified:counts.verified,
  queued:counts.queued,
  running:counts.running,
  retryable:counts.retryable,
  blocked:counts.blocked,
  windowStart:start,
  windowEnd:end,
  nextPosition:decision.position??null,
  holdReason:decision.reason??null,
  productionAllowed:false,
  additionalSpendCents:0
 });
}
