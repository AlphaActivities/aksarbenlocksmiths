import test from 'node:test';
import assert from 'node:assert/strict';
import {approvedAnchorForTask,anchorReplacement,assertScopedAnchorCandidate} from './approved-ai-anchor.mjs';
import {proposeScopedAnchor} from './trusted-runtime/scoped-anchor-proposal.mjs';
import {executeDynamicCandidate} from './trusted-runtime/dynamic-candidate.mjs';
import {validateIntake} from './dynamic-intake.mjs';

const base='a'.repeat(40),path='src/admin/Settings.tsx';
const anchor='const registration = await navigator.serviceWorker.ready;';
const replacement='const registration = await Promise.race([navigator.serviceWorker.ready, delay]);';
const source='const check = true;\n'+anchor+'\nconst done = true;\n';
function approval(){
 return {batchId:'998',client:'mike',policy:{additionalSpend:0,productionAllowed:false,noLiveCustomerDataWrites:true,stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,autonomousExecutionRequired:true},
 tasks:[{position:1,objective:'Repair service worker readiness timeout',acceptance:'TypeScript, notification browser tests at 390,820,1440',dependsOn:[],execution:{mode:'scoped-ai-anchor',base,path,anchor,maxReplacementChars:500}}]};
}
function candidate(){return {[path]:source.replace(anchor,()=>replacement)}}
test('scoped anchor plan yields an exact one-region candidate',()=>{
 const approved=approval();assert.equal(approvedAnchorForTask(approved,1).base,base);
 assert.equal(anchorReplacement({approved,position:1,base,files:{[path]:source},replacement}).candidate,candidate()[path]);
 assert.equal(assertScopedAnchorCandidate({approved,position:1,base,files:{[path]:source},candidate:candidate()}),true);
});
test('caller cannot change AI anchor or authority',()=>{
 const approved=approval(),caller=structuredClone(approved);
 caller.tasks[0].execution.anchor='different anchor string';
 assert.throws(()=>validateIntake(caller,approved),/Unapproved task/);
});
for(const [name,change] of Object.entries({
 source:p=>p.base='bad',
 path:p=>p.path='../package.json',
 maxBudget:p=>p.maxReplacementChars=5000,
 smallBudget:p=>p.maxReplacementChars=10,
 unknownKey:p=>p.allowStaging=true,
 badMode:p=>p.mode='unbounded-ai',
 shortAnchor:p=>p.anchor='const'
}))test('reject unauthorized AI approval '+name,()=>{
 const approved=approval();change(approved.tasks[0].execution);assert.throws(()=>approvedAnchorForTask(approved,1));
});
for(const [name,files] of Object.entries({
 extraFile:{...candidate(),'src/admin/admin.css':'body{}'},
 wrongContext:{[path]:source.replace(anchor,()=>replacement).replace('const check = true','const check = false')},
 wrongPath:{'src/admin/admin.css':replacement},
 unchanged:{[path]:source},
 oversized:{[path]:source.replace(anchor,()=>'x'.repeat(501))},
 missing:{}
}))test('reject scoped AI candidate '+name,()=>{
 assert.throws(()=>assertScopedAnchorCandidate({approved:approval(),position:1,base,files:{[path]:source},candidate:files}));
});
test('reject ambiguous source anchor',()=>{
 assert.throws(()=>anchorReplacement({approved:approval(),position:1,base,files:{[path]:source+anchor},replacement}));
});
test('reject wrong source commit',()=>{
 assert.throws(()=>anchorReplacement({approved:approval(),position:1,base:'b'.repeat(40),files:{[path]:source},replacement}));
});
test('free-bound model may only choose replacement text, not destination or code around anchor',async()=>{
 const approved=approval();let calls=0;
 const ai={run:async(model,input)=>{calls++;assert.equal(model,'@cf/qwen/qwen2.5-coder-32b-instruct');assert.ok(input.max_tokens<=1024);return {response:JSON.stringify({replacement})}}};
 const proposal=await proposeScopedAnchor({approved,position:1,base,files:{[path]:source},ai,freePlanConfirmed:true});
 assert.equal(calls,1);assert.equal(proposal.edits[0].path,path);assert.equal(proposal.edits[0].before,anchor);
 assert.equal(proposal.edits[0].after,replacement);
});
test('no model call without Free confirmation',async()=>{
 let calls=0;const ai={run:async()=>{calls++;return {response:JSON.stringify({replacement})}}};
 await assert.rejects(proposeScopedAnchor({approved:approval(),position:1,base,files:{[path]:source},ai,freePlanConfirmed:false}),/Free AI binding/);
 assert.equal(calls,0);
});
test('model rejects arbitrary edits schema',async()=>{
 const ai={run:async()=>({response:JSON.stringify({replacement,path:'package.json'})})};
 await assert.rejects(proposeScopedAnchor({approved:approval(),position:1,base,files:{[path]:source},ai,freePlanConfirmed:true}),/schema/);
});
test('independent browser receipt is still mandatory after AI candidate validation',async()=>{
 const approved=approval();let testing=0;const ports={propose:async()=>({base,edits:[{path,before:anchor,after:replacement}]}),testCandidate:async({digest})=>{testing++;return {passed:true,digest,base,position:1,sha:'b'.repeat(40),runId:22,widths:[390,820,1440],notificationsPassed:true,evidence:'independent browser'}}};
 const result=await executeDynamicCandidate({manifest:structuredClone(approved),approved,position:1,base,files:{[path]:source},ports});
 assert.equal(result.status,'candidate-verified');assert.equal(testing,1);
 ports.testCandidate=async()=>({passed:false});
 await assert.rejects(executeDynamicCandidate({manifest:structuredClone(approved),approved,position:1,base,files:{[path]:source},ports}),/acceptance rejected/);
});

import approval904 from './requests/batch-904-approval.json' with {type:'json'};
test('Batch 904 is a pinned independently approved AI styling task',()=>{
 const plan=approvedAnchorForTask(approval904,1);
 assert.equal(plan.base,'96ffd7b688db135e916e13b51918e625183147c6');
 assert.equal(plan.path,'src/admin/Settings.tsx');
 assert(plan.anchor.includes('onClick={() => {'));
 assert.equal(validateIntake(structuredClone(approval904),approval904),true);
 const replacement=plan.anchor.replace('<button disabled=','<button style={{minHeight: 48, fontWeight: 700}} disabled=');
 const source='start\n'+plan.anchor+'\nfinish';
 assert.equal(assertScopedAnchorCandidate({approved:approval904,position:1,base:plan.base,files:{[plan.path]:source},candidate:{[plan.path]:source.replace(plan.anchor,replacement)}}),true);
});
