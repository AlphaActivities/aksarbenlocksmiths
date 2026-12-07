import test from 'node:test';
import assert from 'node:assert/strict';
import {candidatePathsForTask,requireCandidatePaths} from './batch002-path-policy.mjs';
import {approvedPatchForTask} from './approved-patch.mjs';
import {approvedAnchorForTask} from './approved-ai-anchor.mjs';
import {validateMultiPlan} from './approved-ai-multi.mjs';
import {validateDynamicEnvelope} from './trusted-runtime/dynamic-ci-adapter.mjs';
import {pilotCandidateDigest} from './trusted-runtime/pilot-ci-adapter.mjs';

const base='a'.repeat(40);
const main='src/admin/main.tsx';
const css='src/admin/admin.css';
const policy={additionalSpend:0,productionAllowed:false,noLiveCustomerDataWrites:true,stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,autonomousExecutionRequired:true};
function fixture(batchId='002',position=1,path=main){
 return {batchId,client:'mike',policy:{...policy},tasks:Array.from({length:position},(_,i)=>({
  position:i+1,assignmentId:String(i+11).padStart(3,'0'),objective:'Bounded synthetic visual task',
  acceptance:'Independent visual evidence required',dependsOn:i?[i]:[],
  execution:{mode:'approved-edits',base,edits:[{path:i+1===position?path:main,before:'unique visual anchor',after:'updated visual anchor'}]}
 }))};
}
test('legacy batch scopes remain unchanged',()=>{
 const a=fixture('917');
 assert.deepEqual(candidatePathsForTask(a,1),['src/admin/Settings.tsx','src/admin/Entrance.tsx','src/admin/admin.css']);
 assert.throws(()=>requireCandidatePaths(a,1,[main]),/scope/);
});
test('Batch 002 allows only specified luxury navigation source for each position',()=>{
 const expected={1:[main],2:[css],3:[main],4:[css],5:[css],6:[css],7:[css],8:[main,css],9:[],10:[]};
 const a=fixture('002',10);
 for(const [position,paths] of Object.entries(expected)){
  assert.deepEqual(candidatePathsForTask(a,Number(position)),paths);
  if(paths.length)assert.equal(requireCandidatePaths(a,Number(position),paths),true);
  assert.throws(()=>requireCandidatePaths(a,Number(position),['src/admin/Settings.tsx']),/scope/);
 }
});
test('approved exact edits stay inside assigned luxury file',()=>{
 const ok=fixture('002',2,css);
 assert.equal(approvedPatchForTask(ok,2).edits[0].path,css);
 ok.tasks[1].execution.edits[0].path=main;
 assert.throws(()=>approvedPatchForTask(ok,2),/scope/);
});
test('scoped AI anchors cannot escape the exact button file',()=>{
 const a=fixture('002',1);
 a.tasks[0].execution={mode:'scoped-ai-anchor',base,path:main,anchor:'unique marker for existing button',maxReplacementChars:500};
 assert.equal(approvedAnchorForTask(a,1).path,main);
 a.tasks[0].execution.path='netlify/functions/crm.mjs';
 assert.throws(()=>approvedAnchorForTask(a,1),/scope/);
});
test('multifile task 8 permits only main and CSS',()=>{
 const a=fixture('002',8);
 const plan={mode:'scoped-ai-multi',base,targets:[
  {path:main,anchor:'unique menu control region',maxReplacementChars:200},
  {path:css,anchor:'unique menu style region',maxReplacementChars:200}
 ]};
 assert.equal(validateMultiPlan(plan,a,8),plan);
 plan.targets[1].path='public/admin/sw.js';
 assert.throws(()=>validateMultiPlan(plan,a,8),/scope/);
});
test('no executable file paths for visual verification positions 019 and 020',()=>{
 const a=fixture('002',10);
 assert.deepEqual(candidatePathsForTask(a,9),[]);
 assert.deepEqual(candidatePathsForTask(a,10),[]);
 assert.throws(()=>requireCandidatePaths(a,9,[css]),/scope/);
});
test('unsigned or unsafe Batch 002 policies never authorize changes',()=>{
 const a=fixture();a.policy.productionAllowed=true;
 assert.throws(()=>candidatePathsForTask(a,1),/scope/);
 a.policy.productionAllowed=false;a.policy.additionalSpend=1;
 assert.throws(()=>candidatePathsForTask(a,1),/scope/);
});
test('reject duplicate files and unrelated backend writes',()=>{
 const a=fixture();
 assert.throws(()=>requireCandidatePaths(a,1,[main,main]),/scope/);
 assert.throws(()=>requireCandidatePaths(a,1,['package.json']),/scope/);
 assert.throws(()=>requireCandidatePaths(a,1,['netlify/functions/crm.mjs']),/scope/);
});
test('GitHub acceptance envelope refuses unrelated candidate files',async()=>{
 const a=fixture();
 const files={'src/admin/Settings.tsx':'not approved'};
 const env={kind:'alpha-v2-dynamic-test',batchId:'002',client:'mike',position:1,base,digest:await pilotCandidateDigest(files),files};
 await assert.rejects(validateDynamicEnvelope(env,a),/scope/);
 env.files={[main]:'reviewed navigation candidate'};
 env.digest=await pilotCandidateDigest(env.files);
 assert.equal((await validateDynamicEnvelope(env,a)).position,1);
});
