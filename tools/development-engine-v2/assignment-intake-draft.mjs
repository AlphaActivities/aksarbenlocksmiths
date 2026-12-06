import {validateIntake} from './dynamic-intake.mjs';
import {validateMultiPlan} from './approved-ai-multi.mjs';
import {allowedPaths} from './batch-001-executor.mjs';

// Draft preparation only. No authorization, network call, submission, signing or deployment.
export function prepareAssignmentDraft({batchId,client,tasks}){
 if(typeof batchId!=='string'||!/^[0-9]{3,12}$/.test(batchId)||client!=='mike'||!Array.isArray(tasks)||tasks.length<1||tasks.length>300)throw Error('Unsupported draft');
 const manifest={batchId,client,policy:{additionalSpend:0,productionAllowed:false,stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,noLiveCustomerDataWrites:true,autonomousExecutionRequired:true},tasks:tasks.map((t,i)=>{
  if(!t||typeof t.objective!=='string'||!t.objective.trim()||typeof t.acceptance!=='string'||!t.acceptance.trim()||!Array.isArray(t.dependsOn)||new Set(t.dependsOn).size!==t.dependsOn.length||t.dependsOn.some(d=>!Number.isInteger(d)||d<1||d>i))throw Error('Invalid draft task');
  const e=t.execution;
  if(e?.mode==='scoped-ai-multi')validateMultiPlan(e);
  else if(e?.mode==='approved-edits'){
   if(typeof e.base!=='string'||!/^[a-f0-9]{40}$/.test(e.base)||!Array.isArray(e.edits)||!e.edits.length||e.edits.length>8)throw Error('Exact proposed edits required');
   let size=0;
   for(const edit of e.edits){
    if(typeof edit.path!=='string'||!allowedPaths.includes(edit.path)||typeof edit.before!=='string'||!edit.before||typeof edit.after!=='string'||edit.before===edit.after)throw Error('Invalid proposed edit');
    size+=edit.before.length+edit.after.length;
   }
   if(size>16000)throw Error('Proposed edits exceed bounded scope');
  } else throw Error('Approved edits or bounded AI target plan required');
  return {position:i+1,objective:t.objective,acceptance:t.acceptance,dependsOn:[...t.dependsOn],execution:structuredClone(e)};
 })};
 validateIntake(manifest,manifest);
 return {status:'draft-only',authorizationRequired:true,manifest};
}
