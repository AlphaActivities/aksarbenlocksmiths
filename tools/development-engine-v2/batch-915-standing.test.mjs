import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {checkStandingAssignment} from './standing-preview-policy.mjs';
import {validateMultiPlan,multiCandidate,assertMultiCandidate} from './approved-ai-multi.mjs';
import {checkMikeBellWobble} from './trusted-runtime/mike-bell-visual-contract.mjs';
import {proposeScopedMulti} from './trusted-runtime/scoped-multi-proposal.mjs';

const manifest=JSON.parse(readFileSync(new URL('./requests/batch-915-standing-preview.json',import.meta.url),'utf8'));
const grant={version:1,grantId:'mike-private-preview-v1',repository:'AlphaActivities/aksarbenlocksmiths',client:'mike',allowedPaths:['src/admin/Entrance.tsx','src/admin/admin.css'],allowedModes:['scoped-ai-multi','approved-edits'],maxTasks:2,issuedAt:'2026-12-06T00:00:00.000Z',expiresAt:'2027-12-06T00:00:00.000Z',rules:{additionalSpend:0,productionAllowed:false,stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,noLiveCustomerDataWrites:true,autonomousExecutionRequired:true}};
const task=manifest.tasks[0],plan=task.execution;
const target=plan.targets[0];
const expected=task.objective.slice(task.objective.indexOf('byte for byte: ')+15);
const files={[target.path]:'before\n'+target.anchor+'\nafter'};

test('Batch915 is scoped to one CSS rule under the unchanged bounded owner grant',()=>{
 assert.equal(manifest.batchId,'915');
 assert.equal(plan.base,'a9c85e054bf735f046ff3ac59d29e8ac9b3378e8');
 assert.deepEqual(plan.targets.map(x=>x.path),['src/admin/admin.css']);
 assert.equal(checkStandingAssignment(grant,manifest,new Date('2026-12-06T21:00:00.000Z')),true);
 assert.deepEqual(validateMultiPlan(plan),plan);
 assert.equal(target.anchor,'.c1-launch-bell-icon svg { animation: c1-spin 1.4s ease-in-out infinite; }');
 assert(expected.includes('@keyframes c1-bell-wobble'));
});
test('Wobble preflight accepts bounded angles and rejects full spin',()=>{
 assert.equal(checkMikeBellWobble({[target.path]:expected}),true);
 assert.throws(()=>checkMikeBellWobble({[target.path]:expected.replace('-17deg','-360deg')}),/wobble contract/);
 assert.throws(()=>checkMikeBellWobble({[target.path]:expected.replace('3.1s','1.4s')}),/wobble contract/);
});
test('One file candidate cannot change surrounding bytes or add unauthorized files',()=>{
 const c=multiCandidate({plan,base:plan.base,files,replacements:{[target.path]:expected}});
 assert.equal(assertMultiCandidate({plan,base:plan.base,files,candidate:c}),true);
 assert.equal(c[target.path],'before\n'+expected+'\nafter');
 assert.throws(()=>assertMultiCandidate({plan,base:plan.base,files,candidate:{[target.path]:'tampered'+c[target.path]}}));
 assert.throws(()=>multiCandidate({plan,base:plan.base,files,replacements:{[target.path]:expected,'src/admin/Entrance.tsx':'extra'}}));
});
test('AI can prepare a precise CSS-only assignment with existing free binding contract',async()=>{
 const response=await proposeScopedMulti({ai:{run:async()=>({response:JSON.stringify({[target.path]:expected})})},freePlanConfirmed:true,approved:manifest,position:1,base:plan.base,files});
 assert.deepEqual(response.edits,[{path:target.path,before:target.anchor,after:expected}]);
});
