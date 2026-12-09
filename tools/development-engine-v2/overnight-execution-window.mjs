import {MAX_OVERNIGHT_ASSIGNMENTS} from './batch-identity.mjs';
// Pure policy, not a scheduler or an authorization boundary.
// The trusted runner supplies independently verified grants and database receipts.
const SHA=/^[0-9a-f]{64}$/;
const BATCH=/^[0-9]{3,6}$/;
const allowed=new Set(['queued','running','verified','retryable','blocked']);
const stamp=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(x)?Date.parse(x):NaN;
const own=(x,k)=>Object.prototype.hasOwnProperty.call(x,k);
export function validateOvernightWindow(window){
 const start=stamp(window?.startsAt),end=stamp(window?.endsAt);
 if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start||end-start>16*3600*1000)
  throw Error('Overnight window must be a bounded explicit instant range');
 return Object.freeze({start,end});
}
export function evaluateOvernightTick({checkpoint,authorization,now}){
 if(!Number.isFinite(now))throw Error('Execution clock unavailable');
 const c=checkpoint,window=validateOvernightWindow(c?.window);
 if(c?.version!==1||!BATCH.test(c.batchId??'')||!SHA.test(c.manifestDigest??'')||
  !Array.isArray(c.tasks)||c.tasks.length<1||c.tasks.length>MAX_OVERNIGHT_ASSIGNMENTS||
  !Number.isInteger(c.maxAttemptsPerTask)||c.maxAttemptsPerTask<1||c.maxAttemptsPerTask>3||
  !Number.isInteger(c.remainingOperations)||c.remainingOperations<0||c.remainingOperations>10000||
  c.maxSpendCents!==0||c.spentCents!==0||
  c.productionAllowed!==false||c.liveCustomerWritesAllowed!==false)
  throw Error('Invalid bounded overnight checkpoint');
 let previousId=null,working=0;
 for(let i=0;i<c.tasks.length;i++){
  const t=c.tasks[i];
  if(!t||t.position!==i+1||!/^\d{3,12}$/.test(t.assignmentId??'')||
   (i===0&&BigInt(t.assignmentId)<8000n)||
   (previousId!==null&&BigInt(t.assignmentId)!==previousId+1n)||
   !allowed.has(t.status)||!Number.isInteger(t.attempts)||t.attempts<0||
   t.attempts>c.maxAttemptsPerTask||
   !Array.isArray(t.dependencies)||t.dependencies.some((d,j)=>!Number.isInteger(d)||d<1||d>=t.position||t.dependencies.indexOf(d)!==j)||
   (t.status==='verified'&&(!t.receipt||t.receipt.verified!==true||!SHA.test(t.receipt.digest??'')))||
   (t.status!=='verified'&&own(t,'receipt')&&t.receipt!==null)||
   (t.status==='running'&&(!t.lease||typeof t.lease!=='string'||t.lease.length>128)))
   throw Error('Invalid ordered or unverified assignment checkpoint');
  if(t.status==='running')working++;
  previousId=BigInt(t.assignmentId);
 }
 if(working>1)throw Error('Concurrent assignment leases detected');
 if(c.tasks.every(t=>t.status==='verified'))return {action:'complete',completed:c.tasks.length};
 if(authorization?.verified!==true||authorization.batchId!==c.batchId||
  authorization.manifestDigest!==c.manifestDigest||
  authorization.revoked!==false||authorization.productionAllowed!==false||
  authorization.additionalSpend!==0||
  !Number.isFinite(authorization.expiresAt)||authorization.expiresAt<=now||
  !Number.isFinite(authorization.windowStart)||!Number.isFinite(authorization.windowEnd)||
  authorization.windowEnd<=authorization.windowStart||
  authorization.windowEnd-authorization.windowStart>16*3600000||
  authorization.windowEnd>authorization.expiresAt||
  authorization.windowStart!==window.start||authorization.windowEnd!==window.end)
  return {action:'pause',reason:'independent-authorization'};
 if(now<window.start)return {action:'pause',reason:'window-not-started'};
 if(now>=window.end)return {action:'pause',reason:'window-ended'};
 if(working===1){
  const t=c.tasks.find(x=>x.status==='running');
  return {action:'reconcile',position:t.position,reason:'existing-durable-lease'};
 }
 const t=c.tasks.find(t=>t.status!=='verified');
 if(t.status==='blocked')return {action:'pause',reason:'blocked',position:t.position};
 if(t.dependencies.some(d=>c.tasks[d-1].status!=='verified'))
  return {action:'pause',reason:'dependency',position:t.position};
 if(!c.remainingOperations)return {action:'pause',reason:'operation-budget',position:t.position};
 if(t.attempts>=c.maxAttemptsPerTask)
  return {action:'pause',reason:'retry-limit',position:t.position};
 if(t.status==='retryable'){
  if(!Number.isFinite(t.retryAfter)||t.retryAfter>window.end)
   return {action:'pause',reason:'retry-outside-window',position:t.position};
  if(now<t.retryAfter)return {action:'pause',reason:'retry-backoff',position:t.position};
 }
 return {action:t.status==='retryable'?'retry':'claim',position:t.position,assignmentId:t.assignmentId};
}
