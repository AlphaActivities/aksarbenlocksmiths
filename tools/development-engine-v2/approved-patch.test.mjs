import test from 'node:test';
import assert from 'node:assert/strict';
import {approvedPatchForTask, approvedPatchProposal, assertApprovedPatchCandidate} from './approved-patch.mjs';
import {validateIntake} from './dynamic-intake.mjs';
import {executeDynamicCandidate} from './trusted-runtime/dynamic-candidate.mjs';

const base='a'.repeat(40), path='src/admin/Settings.tsx', old='original unique anchor';
function approval(){
 return {batchId:'998',client:'mike',policy:{
  additionalSpend:0,productionAllowed:false,noLiveCustomerDataWrites:true,
  stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,autonomousExecutionRequired:true
 },tasks:[{position:1,objective:'Correct authorized notification behavior',acceptance:'Typecheck, browser at three widths and exact approved edits',dependsOn:[],
  execution:{mode:'approved-edits',base,edits:[{path,before:old,after:'corrected unique anchor'}]}
 }]};
}
test('reviewed plan produces an exact deterministic candidate',()=>{
 const approved=approval(),files={[path]:old};
 const proposal=approvedPatchProposal({approved,position:1,base,files});
 assert.equal(proposal.edits[0].after,'corrected unique anchor');
 assert.equal(assertApprovedPatchCandidate({approved,position:1,base,files,candidate:{[path]:'corrected unique anchor'}}),true);
});
test('intake refuses modified reviewer approved edit plan',()=>{
 const approved=approval(),input=structuredClone(approved);
 input.tasks[0].execution.edits[0].after='surprise';
 assert.throws(()=>validateIntake(input,approved),/Unapproved task/);
});
for(const [name,change] of Object.entries({
 source:p=>p.base='b'.repeat(40),
 scope:p=>p.edits[0].path='../src/admin/Settings.tsx',
 unauthorizedFile:p=>p.edits[0].path='package.json',
 missingAnchor:p=>p.edits[0].before='not present',
 invalidMode:p=>p.mode='free-form',
 extraProperty:p=>p.allowProduction=true,
 oversized:p=>p.edits[0].after='x'.repeat(16001)
}))test('reject reviewer patch change '+name,()=>{
 const approved=approval();change(approved.tasks[0].execution);
 assert.throws(()=>approvedPatchProposal({approved,position:1,base,files:{[path]:old}}));
});
for(const [name,candidate] of Object.entries({
 otherText:{[path]:'unreviewed content'},
 extraFile:{[path]:'corrected unique anchor','src/admin/admin.css':'a{}'},
 missingFile:{},
 previousContent:{[path]:old}
}))test('reject candidate '+name,()=>{
 assert.throws(()=>assertApprovedPatchCandidate({approved:approval(),position:1,base,files:{[path]:old},candidate}));
});
test('reject ambiguous edit anchor rather than first occurrence',()=>{
 assert.throws(()=>approvedPatchProposal({approved:approval(),position:1,base,files:{[path]:old+'\\n'+old}}));
});
test('no approval plan means unknown task cannot become a candidate',async()=>{
 const approved=approval();delete approved.tasks[0].execution;
 const ports={propose:async()=>({base,edits:[{path,before:old,after:'new'}]}),
  testCandidate:async()=>{throw Error('Must not call acceptance')}};
 await assert.rejects(executeDynamicCandidate({manifest:structuredClone(approved),approved,position:1,base,files:{[path]:old},ports}),/Unapproved candidate/);
});
test('approved plan accepts only the reviewer specified candidate before browser acceptance',async()=>{
 const approved=approval();
 const ports={propose:async()=>({base,edits:[{path,before:old,after:'corrected unique anchor'}]}),
  testCandidate:async({digest})=>({passed:true,digest,base,position:1,sha:'c'.repeat(40),runId:22,widths:[390,820,1440],notificationsPassed:true,evidence:'independent QA'})};
 const result=await executeDynamicCandidate({manifest:structuredClone(approved),approved,position:1,base,files:{[path]:old},ports});
 assert.equal(result.candidate[path],'corrected unique anchor');
 ports.propose=async()=>({base,edits:[{path,before:old,after:'unreviewed change'}]});
 await assert.rejects(executeDynamicCandidate({manifest:structuredClone(approved),approved,position:1,base,files:{[path]:old},ports}),/Candidate differs/);
});
test('supports indexed approved positions through 300 without inventing approval',()=>{
 const approved=approval();
 approved.batchId='918';
 approved.tasks=Array.from({length:300},(_,i)=>({...structuredClone(approved.tasks[0]),position:i+1,dependsOn:i?[i]:[]}));
 assert.equal(validateIntake(structuredClone(approved),approved),true);
 assert.equal(approvedPatchForTask(approved,300).base,base);
 assert.throws(()=>approvedPatchForTask(approved,301));
});

test('two authorized files are checked together without allowing unrelated modifications',()=>{
 const approved=approval(),css='src/admin/admin.css';
 approved.batchId='918';
 approved.tasks[0].execution.edits.push({path:css,before:'button{color:#fff}',after:'button{color:#fff;font-weight:600}'});
 const files={[path]:old,[css]:'button{color:#fff}'};
 assert.equal(assertApprovedPatchCandidate({approved,position:1,base,files,candidate:{[path]:'corrected unique anchor',[css]:'button{color:#fff;font-weight:600}'}}),true);
 assert.throws(()=>assertApprovedPatchCandidate({approved,position:1,base,files,candidate:{[path]:'corrected unique anchor',[css]:'button{color:#f00;font-weight:600}'}}));
});
