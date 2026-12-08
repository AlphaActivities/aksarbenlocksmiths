import {validateIntake} from './dynamic-intake.mjs';
import {validateMultiPlan} from './approved-ai-multi.mjs';
import {requireBatch002ReleaseReady} from './batch002-release-gate.mjs';

const sha=/^[a-f0-9]{40}$/;
const FILES=Object.freeze(['src/admin/main.tsx','src/admin/admin.css']);
const POLICY=Object.freeze({
 additionalSpend:0,productionAllowed:false,noLiveCustomerDataWrites:true,
 stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,autonomousExecutionRequired:true
});
const keys=(o,expected)=>Boolean(o)&&typeof o==='object'&&!Array.isArray(o)&&
 Object.keys(o).sort().join(',')===expected.slice().sort().join(',');
const exactText=(s,min,max)=>typeof s==='string'&&s.trim().length>=min&&s.length<=max;
const uniqueSource=(source,anchor)=>typeof source==='string'&&
 source.includes(anchor)&&source.indexOf(anchor)===source.lastIndexOf(anchor);

// Objective decomposition is a DRAFT, never a signature, permission grant or production release.
// The model decides useful task count; trusted source inspection and fixed policy decide scope.
export function compileObjectiveDraft({batchId,client,objective,sourceSha,sourceFiles,proposedTasks,firstAssignmentId}){
 if(batchId!=='002'||client!=='mike'||!exactText(objective,10,1200)||
  !sha.test(sourceSha??'')||!Number.isInteger(firstAssignmentId)||firstAssignmentId<1||
  !sourceFiles||!keys(sourceFiles,FILES)||FILES.some(p=>!exactText(sourceFiles[p],12,128000))||
  !Array.isArray(proposedTasks)||proposedTasks.length<1||proposedTasks.length>300)
  throw Error('Objective draft scope or input rejected');
 if(firstAssignmentId+proposedTasks.length-1>999999999999)throw Error('Assignment sequence exhausted');
 let totalBudget=0;
 const tasks=proposedTasks.map((task,i)=>{
  if(!keys(task,['objective','acceptance','targets'])||
    !exactText(task.objective,5,320)||!exactText(task.acceptance,10,800)||
    !Array.isArray(task.targets)||task.targets.length<1||task.targets.length>2)
   throw Error('Model output is not a bounded task proposal');
  for(const target of task.targets){
   if(!keys(target,['path','anchor','maxReplacementChars'])||
     !FILES.includes(target.path)||!exactText(target.anchor,12,500)||
     !Number.isInteger(target.maxReplacementChars)||target.maxReplacementChars<100||target.maxReplacementChars>4000||
     !uniqueSource(sourceFiles[target.path],target.anchor))
    throw Error('Proposed edit anchor is not independently present and unique');
   totalBudget+=target.maxReplacementChars;
  }
  return {position:i+1,assignmentId:String(firstAssignmentId+i).padStart(3,'0'),
   objective:task.objective.trim(),acceptance:task.acceptance.trim(),
   dependsOn:i?[i]:[],execution:{mode:'scoped-ai-multi',base:sourceSha,targets:structuredClone(task.targets)}};
 });
 if(totalBudget>600000)throw Error('Requested development scope exceeds authorized candidate budget');
 const manifest={batchId,client,policy:{...POLICY},tasks};
 for(let i=0;i<tasks.length;i++)validateMultiPlan(tasks[i].execution,manifest,i+1);
 validateIntake(manifest,manifest);
 requireBatch002ReleaseReady(manifest,manifest);
 return {status:'draft-only',authorizationRequired:true,registrationAllowed:false,
  title:'Alpha V2 proposed development plan',originalObjective:objective,manifest};
}

export async function proposeObjectiveDraft({objective,sourceSha,sourceFiles,propose,firstAssignmentId=11}){
 if(typeof propose!=='function')throw Error('Trusted AI planning port required');
 if(!exactText(objective,10,1200))throw Error('Objective input rejected');
 const request={kind:'alpha-v2-objective-plan',client:'mike',objective,
  rule:'Choose 1 to 300 independently testable visual improvement tasks; prefer the smallest useful count. Return only objectives, acceptance and exact anchors in the provided two UI files. No deployments, database edits or credentials.',
  permittedPaths:[...FILES],sourceSha,
  inspectedFiles:FILES.map(path=>({path,content:sourceFiles?.[path]}))};
 const response=await propose(request);
 if(!keys(response,['tasks']))throw Error('Planner output format rejected');
 return compileObjectiveDraft({batchId:'002',client:'mike',objective,sourceSha,sourceFiles,
  proposedTasks:response.tasks,firstAssignmentId});
}
