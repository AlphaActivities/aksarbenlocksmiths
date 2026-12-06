import {validateIntake} from './dynamic-intake.mjs';

// Draft preparation only. Never registers, signs, submits or authorizes work.
export function prepareAssignmentDraft({batchId,client,tasks}){
 if(typeof batchId!=='string'||!/^[0-9]{3,12}$/.test(batchId)||client!=='mike'||!Array.isArray(tasks)||tasks.length<1||tasks.length>300)throw Error('Unsupported draft');
 const manifest={batchId,client,policy:{additionalSpend:0,productionAllowed:false,stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,noLiveCustomerDataWrites:true,autonomousExecutionRequired:true},tasks:tasks.map((t,i)=>{
 if(!t||typeof t.objective!=='string'||!t.objective.trim()||typeof t.acceptance!=='string'||!t.acceptance.trim()||!Array.isArray(t.dependsOn)||new Set(t.dependsOn).size!==t.dependsOn.length||t.dependsOn.some(d=>!Number.isInteger(d)||d<1||d>i))throw Error('Invalid draft task');
 const e=t.execution;
 if(e?.mode!=='approved-edits'||typeof e.base!=='string'||!/^[a-f0-9]{40}$/.test(e.base)||!Array.isArray(e.edits)||!e.edits.length)throw Error('Exact proposed edits required');
 for(const edit of e.edits)if(typeof edit.path!=='string'||!edit.path.startsWith('src/')||edit.path.split('/').some(p=>!p||p==='.'||p==='..')||edit.path.includes('\\')||typeof edit.before!=='string'||!edit.before||typeof edit.after!=='string'||edit.before===edit.after)throw Error('Invalid proposed edit');
 return {position:i+1,objective:t.objective,acceptance:t.acceptance,dependsOn:[...t.dependsOn],execution:structuredClone(e)};
 })};
 // Structural validation only; the draft is NOT an independent approval.
 validateIntake(manifest,manifest);
 return {status:'draft-only',authorizationRequired:true,manifest};
}
