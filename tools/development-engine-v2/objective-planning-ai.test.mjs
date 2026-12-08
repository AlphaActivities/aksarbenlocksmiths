import test from 'node:test';
import assert from 'node:assert/strict';
import {createBoundedObjectiveAI,planObjectiveAutomatically} from './objective-planning-ai.mjs';
import {models} from './workers-ai.mjs';
const main='src/admin/main.tsx',css='src/admin/admin.css';
const sourceFiles={
 [main]:'before\nconst privateMenuToggle = true;\nafter',
 [css]:'.privateMenuDrawer { background: navy; }'
};
const proposed={tasks:[{objective:'Refine premium menu',
 acceptance:'Independently confirm open close and keyboard focus on phone and desktop widths',
 targets:[{path:main,anchor:'const privateMenuToggle = true;',maxReplacementChars:300}]}]};
test('Workers AI automatically chooses one bounded task from a human objective',async()=>{
 let calls=0;
 const ai={run:async(model,input)=>{calls++;assert.equal(model,models.economical);
  assert.equal(input.max_tokens,2048);
  assert(input.messages[1].content.includes('privateMenuToggle'));
  return {response:JSON.stringify(proposed)};
 }};
 const draft=await planObjectiveAutomatically({ai,freePlanConfirmed:true,
 objective:'Upgrade the mobile hamburger menu to a luxury gold experience',
 sourceSha:'a'.repeat(40),sourceFiles,firstAssignmentId:11});
 assert.equal(draft.manifest.tasks.length,1);
 assert.equal(draft.manifest.tasks[0].assignmentId,'011');
 assert.equal(draft.registrationAllowed,false);
 assert.equal(calls,1);
});
test('free budget refusal happens before a model is called',async()=>{
 let calls=0;
 const ai={run:async()=>{calls++;return {response:JSON.stringify(proposed)}}};
 await assert.rejects(planObjectiveAutomatically({ai,freePlanConfirmed:false,
 objective:'Upgrade the mobile hamburger menu to a luxury gold experience',
 sourceSha:'a'.repeat(40),sourceFiles}),/Free confirmation/);
 assert.equal(calls,0);
});
test('model cannot add backend targets or independent approval claims',async()=>{
 const ai={run:async()=>({response:JSON.stringify({tasks:[{...proposed.tasks[0],targets:[{path:'netlify/functions/crm.mjs',anchor:'const privateMenuToggle = true;',maxReplacementChars:300}]}]})})};
 await assert.rejects(planObjectiveAutomatically({ai,freePlanConfirmed:true,
 objective:'Upgrade the mobile hamburger menu to a luxury gold experience',
 sourceSha:'a'.repeat(40),sourceFiles}),/anchor/);
});
test('malformed or verbose output is rejected',async()=>{
 const ai={run:async()=>({response:'some explanatory prose'})};
 const fn=createBoundedObjectiveAI({ai,freePlanConfirmed:true});
 await assert.rejects(fn({kind:'alpha-v2-objective-plan',client:'mike',
 inspectedFiles:[{path:main,content:sourceFiles[main]},{path:css,content:sourceFiles[css]}],
 permittedPaths:[main,css]}),/JSON unavailable/);
});
test('model output cannot claim registration or force spending',async()=>{
 const ai={run:async()=>({response:JSON.stringify({...proposed,registrationAllowed:true})})};
 const fn=createBoundedObjectiveAI({ai,freePlanConfirmed:true});
 await assert.rejects(fn({kind:'alpha-v2-objective-plan',client:'mike',
 inspectedFiles:[{path:main,content:sourceFiles[main]},{path:css,content:sourceFiles[css]}],
 permittedPaths:[main,css]}),/unauthorized fields/);
});
