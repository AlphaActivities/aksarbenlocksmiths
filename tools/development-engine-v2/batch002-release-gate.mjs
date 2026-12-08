import {validateIntake} from './dynamic-intake.mjs';
import {approvedPatchForTask} from './approved-patch.mjs';
import {approvedAnchorForTask} from './approved-ai-anchor.mjs';
import {validateVerificationOnlyPlan} from './verification-only-plan.mjs';
import {validateBatch002AuditPlan} from './batch002-audit-evidence.mjs';
import {validateMultiPlan} from './approved-ai-multi.mjs';

// Replacement Batch 002 review contract. Assignment count is driven by the
// independently authorized objective, never a fixed number.
// This contract grants no approval or execution access on its own.
export function requireBatch002ReleaseReady(manifest,approved){
 validateIntake(manifest,approved);
 if(manifest.batchId!=='002'||approved.batchId!=='002'||
   manifest.tasks.length<1||manifest.tasks.length>300)
  throw Error('Batch 002 requires an independently authorized nonempty plan');
 const seen=new Set();
 for(let i=0;i<approved.tasks.length;i++){
  const position=i+1,task=approved.tasks[i],incoming=manifest.tasks[i];
  if(typeof task.assignmentId!=='string'||!/^[0-9]{3,12}$/.test(task.assignmentId)||
     seen.has(task.assignmentId)||incoming.assignmentId!==task.assignmentId||
     JSON.stringify(task.dependsOn)!==JSON.stringify(i?[i]:[]))
   throw Error('Batch 002 assignment order or identity rejected');
  seen.add(task.assignmentId);
  const exact=approvedPatchForTask(approved,position);
  const bounded=approvedAnchorForTask(approved,position);
  const verification=validateVerificationOnlyPlan(approved,position);
  const audit=validateBatch002AuditPlan(approved,position);
  if(audit!==null){
    if(exact!==null||bounded!==null||verification!==null)
      throw Error('Audit position cannot modify client files');
    continue;
  }
  if(verification!==null)
    throw Error('Batch 002 client changes cannot be proven by a verification-only browser fixture');
  const multi=task.execution?.mode==='scoped-ai-multi'?validateMultiPlan(task.execution,approved,position):null;
  if([exact,bounded,multi].filter(plan=>plan!==null).length!==1)
   throw Error('Each executable Batch 002 task requires one independently reviewed bounded plan');
 }
 return true;
}
