import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {checkStandingAssignment} from './standing-preview-policy.mjs';
import {validateMultiPlan,multiCandidate,assertMultiCandidate} from './approved-ai-multi.mjs';
import {checkMikeBellTextRefinement} from './trusted-runtime/mike-bell-visual-contract.mjs';
import {proposeScopedMulti} from './trusted-runtime/scoped-multi-proposal.mjs';

const manifest=JSON.parse(readFileSync(new URL('./requests/batch-917-standing-preview.json',import.meta.url),'utf8'));
const grant={version:1,grantId:'mike-private-preview-v1',repository:'AlphaActivities/aksarbenlocksmiths',client:'mike',allowedPaths:['src/admin/Entrance.tsx','src/admin/admin.css'],allowedModes:['scoped-ai-multi','approved-edits'],maxTasks:2,issuedAt:'2026-12-06T00:00:00.000Z',expiresAt:'2027-12-06T00:00:00.000Z',rules:{additionalSpend:0,productionAllowed:false,stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,noLiveCustomerDataWrites:true,autonomousExecutionRequired:true}};
const task=manifest.tasks[0],plan=task.execution,target=plan.targets[0];
const expected=task.objective.slice(task.objective.indexOf(': .c1-launch-bell-message')+2);
const files={[target.path]:'before\n'+target.anchor+'\nafter'};
test('Batch917 remains signed-scope compatible and only edits one CSS selector',()=>{
 assert.equal(manifest.batchId,'917');
 assert.equal(plan.base,'2a65702b67f8bc79b712f7835bc94f3fa55f26cd');
 assert.deepEqual(plan.targets.map(x=>x.path),['src/admin/admin.css']);
 assert.equal(checkStandingAssignment(grant,manifest,new Date('2026-12-07T03:00:00.000Z')),true);
 assert.deepEqual(validateMultiPlan(plan),plan);
});
test('Preflight insists on 16px plain text, transparent background and spacing',()=>{
 assert.equal(checkMikeBellTextRefinement({[target.path]:expected}),true);
 for(const bad of [expected.replace('font-size: 16px','font-size: 12px'),expected.replace('border: 0','border: 1px solid gold'),expected.replace('margin-left: 8px','margin-left: 0')]){
  assert.throws(()=>checkMikeBellTextRefinement({[target.path]:bad}),/bare notification contract/);
 }
});
test('AI scoped replacement cannot modify other CSS or add other files',()=>{
 const candidate=multiCandidate({plan,base:plan.base,files,replacements:{[target.path]:expected}});
 assert.equal(assertMultiCandidate({plan,base:plan.base,files,candidate}),true);
 assert.equal(candidate[target.path],'before\n'+expected+'\nafter');
 assert.throws(()=>multiCandidate({plan,base:plan.base,files,replacements:{[target.path]:expected,'src/admin/Entrance.tsx':'extra'}}));
});
test('Existing free AI binding contract prepares exactly one edit',async()=>{
 const response=await proposeScopedMulti({ai:{run:async()=>({response:JSON.stringify({[target.path]:expected})})},freePlanConfirmed:true,approved:manifest,position:1,base:plan.base,files});
 assert.deepEqual(response.edits,[{path:target.path,before:target.anchor,after:expected}]);
});
