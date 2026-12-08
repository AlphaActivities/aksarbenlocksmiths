// Strict unsigned intake contract. This is a proposal, NOT independent signing.
// A trusted signer must authorize the canonical manifest and the database
// must read the matching signer grant before any assignment can run.
import {contiguousEngineeringAssignments,activationInstanceId} from './batch-identity.mjs';
import {validateOvernightWindow} from './overnight-execution-window.mjs';

const SHA=/^[a-f0-9]{64}$/;
const SAFE_BATCH=/^\d{3,6}$/;
const SAFE_REPO=/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/;
const SAFE_PATH=/^(?:src|app|pages|components|tools)\/(?!.*(?:\.\.|\/\/))[a-zA-Z0-9_.\/-]+$/;
const SAFE_OBJECTIVE=x=>typeof x==='string'&&x.trim().length>=10&&x.trim().length<=1200;
const exactKeys=(v,keys)=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join('|')===keys.slice().sort().join('|');
export function compileOvernightIntake({
 batchId,repository,objective,baseCommit,sourcePaths,window,
 maxTasks=1,firstAssignmentId=8000,policy
}={}){
 if(!SAFE_BATCH.test(batchId??'')||!SAFE_REPO.test(repository??'')||
  !SAFE_OBJECTIVE(objective)||!SHA.test(baseCommit??'')||
  !Array.isArray(sourcePaths)||sourcePaths.length<1||sourcePaths.length>12||
  !sourcePaths.every(x=>typeof x==='string'&&SAFE_PATH.test(x)&&!x.includes('/.'))||
  new Set(sourcePaths).size!==sourcePaths.length||
  !exactKeys(policy,['additionalSpend','productionAllowed','liveCustomerDataWritesAllowed'])||
  policy.additionalSpend!==0||policy.productionAllowed!==false||
  policy.liveCustomerDataWritesAllowed!==false)
  throw Error('Overnight objective intake outside fixed permitted scope');
 const span=validateOvernightWindow(window);
 const assignmentIds=contiguousEngineeringAssignments({first:firstAssignmentId,count:maxTasks});
 return Object.freeze({
  status:'draft-only',registrationAllowed:false,signingRequired:true,
  batchId,repository,objective:objective.trim(),baseCommit,
  allowedFiles:[...sourcePaths].sort(),window:{startsAt:window.startsAt,endsAt:window.endsAt},
  durationMs:span.end-span.start,
  policy:{additionalSpend:0,productionAllowed:false,liveCustomerDataWritesAllowed:false},
  plannedAssignmentIds:assignmentIds,
  workflowInstanceId:activationInstanceId(batchId)
 });
}
