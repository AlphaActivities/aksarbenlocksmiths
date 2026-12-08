import test from 'node:test';
import assert from 'node:assert/strict';
import {compileObjectiveDraft,proposeObjectiveDraft} from './objective-planner.mjs';
import {requireBatch002ReleaseReady} from './batch002-release-gate.mjs';
const main='src/admin/main.tsx',css='src/admin/admin.css';
const sourceSha='a'.repeat(40);
const sourceFiles={
 [main]:'intro\nconst uniqueMobileMenu = "ready";\noutro\n',
 [css]:'intro\n.c1-menu-button { border: 1px solid gold; }\noutro\n'
};
const proposal=()=>({objective:'Refine the private mobile navigation',
 acceptance:'Test open and close at 390 and 820 pixels, preserve desktop focus and Escape behavior',
 targets:[
  {path:main,anchor:'const uniqueMobileMenu = "ready";',maxReplacementChars:320},
  {path:css,anchor:'.c1-menu-button { border: 1px solid gold; }',maxReplacementChars:320}
 ]});
const make=n=>compileObjectiveDraft({batchId:'002',client:'mike',
 objective:'Give the private navigation a luxury gold motion upgrade',
 sourceSha,sourceFiles,firstAssignmentId:11,
 proposedTasks:Array.from({length:n},proposal)});
for(const n of [1,2,10,22,100,300])test('automatic planning accepts '+n+' tasks without a ten task constraint',()=>{
 const draft=make(n);
 assert.equal(draft.status,'draft-only');
 assert.equal(draft.authorizationRequired,true);
 assert.equal(draft.registrationAllowed,false);
 assert.equal(draft.manifest.tasks.length,n);
 assert.equal(draft.manifest.tasks[0].assignmentId,'011');
 assert.equal(draft.manifest.tasks[n-1].assignmentId,String(n+10).padStart(3,'0'));
 assert.deepEqual(draft.manifest.tasks.at(-1).dependsOn,n===1?[]:[n-1]);
 assert.equal(requireBatch002ReleaseReady(draft.manifest,draft.manifest),true);
});
test('model can propose a single useful atomic task without owner deciding count',async()=>{
 let requested;
 const draft=await proposeObjectiveDraft({objective:'Improve the menu with tasteful metallic animation',
 sourceSha,sourceFiles,propose:async request=>{requested=request;return {tasks:[proposal()]}}});
 assert.equal(requested.permittedPaths.length,2);
 assert.equal(draft.manifest.tasks.length,1);
});
test('non edit permissions never follow a model generated task',()=>{
 const p=proposal();p.targets[1].path='netlify/functions/crm.mjs';
 assert.throws(()=>compileObjectiveDraft({batchId:'002',client:'mike',objective:'Improve the dashboard menu on iPhone',
 sourceSha,sourceFiles,firstAssignmentId:11,proposedTasks:[p]}),/anchor/);
});
test('reject nonexistent and ambiguous anchors',()=>{
 for(const anchor of ['not a real unique source anchor',
   'intro']){
  const p=proposal();p.targets[0].anchor=anchor;
  assert.throws(()=>compileObjectiveDraft({batchId:'002',client:'mike',objective:'Improve the dashboard menu on iPhone',
   sourceSha,sourceFiles,firstAssignmentId:11,proposedTasks:[p]}));
 }
});
test('reject instruction or policy injection in returned planner fields',()=>{
 const p=proposal();p.productionAllowed=true;
 assert.throws(()=>compileObjectiveDraft({batchId:'002',client:'mike',objective:'Improve the dashboard menu on iPhone',
  sourceSha,sourceFiles,firstAssignmentId:11,proposedTasks:[p]}));
});
test('reject empty work, over 300 positions, missing trusted sequence and unsafe source SHA',()=>{
 for(const [tasks,id,sha] of [[[],11,sourceSha],
   [Array.from({length:301},proposal),11,sourceSha],
   [[proposal()],null,sourceSha],
   [[proposal()],11,'unverified']]){
  assert.throws(()=>compileObjectiveDraft({batchId:'002',client:'mike',
   objective:'Improve the dashboard menu on iPhone',sourceSha:sha,sourceFiles,
   firstAssignmentId:id,proposedTasks:tasks}));
 }
});
test('model cannot silently register, sign, or mark its own task verified',async()=>{
 await assert.rejects(proposeObjectiveDraft({objective:'Improve the dashboard menu on iPhone',
 sourceSha,sourceFiles,propose:async()=>({tasks:[proposal()],signed:true})}),/format/);
});
