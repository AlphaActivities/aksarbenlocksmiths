import {validateIntake} from './dynamic-intake.mjs';
import {approvedPatchForTask} from './approved-patch.mjs';
import {approvedAnchorForTask} from './approved-ai-anchor.mjs';
import {validateVerificationOnlyPlan} from './verification-only-plan.mjs';

// Batch 002 has ten real client assignments, starting with 011.
// This check never creates an approval; the caller must already hold the
// independently reviewed, immutable manifest compiled into the private Worker.
export function requireBatch002ReleaseReady(manifest, approved) {
 validateIntake(manifest,approved);
 if(manifest.batchId!=='002'||approved.batchId!=='002'||
    manifest.tasks.length!==10||approved.tasks.length!==10)
   throw Error('Batch 002 requires all ten independently approved tasks');
 const seen=new Set();
 for(let i=0;i<10;i++){
   const position=i+1,task=approved.tasks[i],incoming=manifest.tasks[i];
   if(typeof task.assignmentId!=='string'||!/^[0-9]{3,12}$/.test(task.assignmentId)||
      (i===0&&task.assignmentId!=='011')||seen.has(task.assignmentId)||
      incoming.assignmentId!==task.assignmentId||
      JSON.stringify(task.dependsOn)!==JSON.stringify(i?[i]:[]))
     throw Error('Batch 002 assignment order or identity rejected');
   seen.add(task.assignmentId);
   const exact=approvedPatchForTask(approved,position);
   const bounded=approvedAnchorForTask(approved,position);
   const verification=validateVerificationOnlyPlan(approved,position);
   if([exact,bounded,verification].filter(plan=>plan!==null).length!==1)
     throw Error('Batch 002 requires exactly one independently reviewed execution plan per task');
 }
 return true;
}
