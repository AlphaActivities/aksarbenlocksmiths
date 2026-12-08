import {assertMultiCandidate,validateMultiPlan} from '../approved-ai-multi.mjs';
import {assertAssignment011Candidate} from '../assignment011-scope.mjs';
import {approvedPatchForTask, assertApprovedPatchCandidate} from '../approved-patch.mjs';
import {approvedAnchorForTask,assertScopedAnchorCandidate} from '../approved-ai-anchor.mjs';
import {validateIntake} from '../dynamic-intake.mjs';
import {candidatePathsForTask,requireCandidatePaths} from '../batch002-path-policy.mjs';
import {pilotCandidateDigest} from './pilot-ci-adapter.mjs';
const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
// Candidate-only execution. No publication or staging authority in this component.
export async function executeDynamicCandidate({manifest,approved,position,base,files,ports}){
 validateIntake(manifest,approved);
 const task=approved.tasks[position-1];
 const authorizedPaths=candidatePathsForTask(approved,position);
 if(!Number.isInteger(position)||!task||!sha(base))throw Error('Invalid assignment');
 const proposal=await ports.propose({objective:task.objective,acceptance:task.acceptance,base,files:Object.fromEntries(authorizedPaths.filter(p=>Object.hasOwn(files,p)&&typeof files[p]==='string').map(p=>[p,files[p]]))});
 if(proposal?.base!==base||!Array.isArray(proposal.edits)||proposal.edits.length<1||proposal.edits.length>8)throw Error('Invalid scoped proposal');
 requireCandidatePaths(approved,position,proposal.edits.map(edit=>edit?.path));
 const output={...files};
 for(const edit of proposal.edits){
  const source=output[edit.path];
  if(!edit||typeof edit.before!=='string'||!edit.before||typeof source!=='string'||source.indexOf(edit.before)<0||source.indexOf(edit.before)!==source.lastIndexOf(edit.before)||
     typeof edit.after!=='string'||!edit.after.trim()||edit.after===edit.before)throw Error('Invalid scoped replacement');
  output[edit.path]=source.replace(edit.before,()=>edit.after);
 }
 const candidate=Object.fromEntries(Object.entries(output).filter(([p,v])=>v!==files[p]));
 if(!Object.keys(candidate).length||Object.keys(candidate).some(p=>!authorizedPaths.includes(p)))throw Error('Candidate scope rejected');
 if(task.execution?.mode==='scoped-ai-multi'){
 validateMultiPlan(task.execution,approved,position);
 assertMultiCandidate({plan:task.execution,base,files,candidate,approved,position});
 }else if(approvedPatchForTask(approved,position)){
 assertApprovedPatchCandidate({approved,position,base,files,candidate});
 }else if(approvedAnchorForTask(approved,position)){
 assertScopedAnchorCandidate({approved,position,base,files,candidate});
 }else if(approved.batchId==='903'){
 const path='src/admin/Settings.tsx';
 if(base!=='8933908a8e6e7e72982985b4efb07d1fb1842eaf'||position<1||position>2||Object.keys(candidate).join(',')!==path||candidate[path]!==files[path]+'\n// Alpha V2 isolated sequential validation 903 position '+position+'.\n')throw Error('Batch 903 exact comment scope rejected');
 }else if(approved.batchId==='902'){
 const path='src/admin/Settings.tsx';
 if(base!=='8933908a8e6e7e72982985b4efb07d1fb1842eaf'||Object.keys(candidate).join(',')!==path||candidate[path]!==files[path]+'\n// Alpha V2 staging validation 902.\n')throw Error('Batch 902 exact comment scope rejected');
 }else if(['900','901','011'].includes(approved.batchId)) assertAssignment011Candidate({base,expectedBase:'6a0fd394602146f3de79e955143d5b39c0c14a5b',candidate});
 else throw Error('Unapproved candidate without an execution plan');
 const digest=await pilotCandidateDigest(candidate);
 const receipt=await ports.testCandidate({position,base,candidate,digest});
 if(receipt?.passed!==true||receipt.digest!==digest||receipt.base!==base||receipt.position!==position||!sha(receipt.sha)||!Number.isSafeInteger(receipt.runId)||receipt.runId<1||JSON.stringify(receipt.widths)!=='[390,820,1440]'||receipt.notificationsPassed!==true||!receipt.evidence)throw Error('Candidate acceptance rejected');
 return {status:'candidate-verified',candidate,receipt};
}
