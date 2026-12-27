// Pure review module. No transport, activation, launch or ledger publication.
// All inputs must be derived from independently verified receipts, never user
// claims. Even a matching review plan is NOT execution authority.
export const dimensions=Object.freeze(['databaseBytes','storageBytes','requests','workflowSteps','browserMs','egressBytes','workflowStateBytes']);
export const ceilings=Object.freeze([5000000,5000000,100,30,120000,10000000,1000000]);
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const integer=x=>Number.isSafeInteger(x)&&x>=0;
const exact=(o,keys)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const deny=reason=>Object.freeze({reviewable:false,executionAuthorized:false,activationAuthorized:false,migrationAuthorized:false,reason});
const vector=v=>Array.isArray(v)&&v.length===7&&Array.from(v).every((n,i)=>integer(n)&&n<=ceilings[i]);
const id='zkmpjxqalntloinlaxmh', sha='d39a24009d420f00e1d9bc6b0715f4a326a32069';
// Structural review only, cryptographic receipt validation remains a separate port.
export function reviewBoundedPilot(plan){
 try{
  if(!exact(plan,['assignmentId','projectRef','candidateSha','scopeDigest','riskDigest','enforcementDigest','grantDigest','budget','operations'])||
   plan.assignmentId!=='8019'||plan.projectRef!==id||plan.candidateSha!==sha||
   ![plan.scopeDigest,plan.riskDigest,plan.enforcementDigest,plan.grantDigest].every(digest)||
   !vector(plan.budget)||!Array.isArray(plan.operations)||plan.operations.length<1||plan.operations.length>12)
   return deny('incomplete or wrong pilot identity');
  const sum=Array(7).fill(0), names=new Set(), hashes=new Set(), rows=[];
  for(const [i,o] of plan.operations.entries()){
   if(!exact(o,['slot','operationId','operationDigest','budget'])||o.slot!==i+1||
    typeof o.operationId!=='string'||!/^[a-z][a-z0-9_]{0,63}$/.test(o.operationId)||names.has(o.operationId)||
    !digest(o.operationDigest)||hashes.has(o.operationDigest)||!vector(o.budget)||!o.budget.some(x=>x>0))
    return deny('invalid or repeated operation');
   names.add(o.operationId);hashes.add(o.operationDigest);
   for(let j=0;j<7;j++){sum[j]+=o.budget[j];if(sum[j]>plan.budget[j])return deny('cumulative '+dimensions[j]+' cap');}
   rows.push(Object.freeze({...o,budget:Object.freeze([...o.budget])}));
  }
  return Object.freeze({reviewable:true,executionAuthorized:false,activationAuthorized:false,migrationAuthorized:false,
   scopeDigest:plan.scopeDigest,riskDigest:plan.riskDigest,enforcementDigest:plan.enforcementDigest,grantDigest:plan.grantDigest,
   assignmentId:plan.assignmentId,projectRef:plan.projectRef,candidateSha:plan.candidateSha,
   budget:Object.freeze([...plan.budget]),total:Object.freeze(sum),operations:Object.freeze(rows)});
 }catch{return deny('invalid pilot input');}
}
// A response to DELETE (closing) or a connection end is insufficient. Check
// authenticated terminal session details separately against the expected session
// from the independent launch receipt. This validates retrospective evidence;
// it cannot enforce a hard browser lifetime. Missing/late closure means HOLD.
export function reviewBrowserClosure(input){
 const hold=reason=>Object.freeze({closureAccepted:false,hold:true,automaticRetry:false,executionAuthorized:false,reason});
 try{
  const {expected,session,observedAt}=input??{};
  if(!exact(expected,['sessionId','debitAt','budgetMs'])||typeof expected.sessionId!=='string'||
   !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(expected.sessionId)||
   !integer(expected.debitAt)||!integer(expected.budgetMs)||expected.budgetMs===0||expected.budgetMs>ceilings[4]||
   !session||session.sessionId!==expected.sessionId||![session.startTime,session.endTime,observedAt].every(integer)||
   !integer(session.closeReason)||session.startTime<expected.debitAt||session.endTime<=session.startTime||
   session.endTime>observedAt||session.endTime-expected.debitAt>expected.budgetMs)
    return hold('unverified or over-budget provider closure');
  return Object.freeze({closureAccepted:true,hold:true,automaticRetry:false,executionAuthorized:false,
    sessionId:session.sessionId,durationMs:session.endTime-session.startTime,closeReason:session.closeReason,
    reason:'terminal session evidence only; requires independent outcome proof'});
 }catch{return hold('invalid provider closure');}
}
