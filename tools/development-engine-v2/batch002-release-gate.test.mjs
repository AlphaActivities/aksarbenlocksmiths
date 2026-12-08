import test from 'node:test';
import assert from 'node:assert/strict';
import {requireBatch002ReleaseReady} from './batch002-release-gate.mjs';

const base='a'.repeat(40);
const main='src/admin/main.tsx';
const css='src/admin/admin.css';
const policy={additionalSpend:0,productionAllowed:false,noLiveCustomerDataWrites:true,stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,autonomousExecutionRequired:true};
const make=(n=1)=>({batchId:'002',client:'mike',policy:{...policy},tasks:Array.from({length:n},(_,i)=>({
 position:i+1,assignmentId:String(i+11).padStart(3,'0'),objective:'Visible luxury improvement '+(i+1),
 acceptance:'Independent browser and source acceptance '+(i+1),dependsOn:i?[i]:[],
 execution:{mode:'approved-edits',base,edits:[{path:i%2?css:main,before:'unique source anchor '+i,after:'approved visual replacement '+i}]}
}))});
for(const n of [1,2,8,10,22,100,300])
 test('allow '+n+' independently bounded authorized tasks',()=>{
  const manifest=make(n);
  assert.equal(requireBatch002ReleaseReady(structuredClone(manifest),manifest),true);
 });
test('legacy audit-only positions still require their independently signed plan',()=>{
 const m=make(10);m.tasks[8].execution={mode:'independent-audit',base,reportDigest:'b'.repeat(64),requirements:['mike-source','browser-layout-report','keyboard-focus-report','motion-safety-report']};
 m.tasks[9].execution={mode:'independent-audit',base,reportDigest:'b'.repeat(64),requirements:['approved-manifest','github-acceptance','signed-approval','supabase-matching-receipt','owner-mobile-visual-attestation']};
 assert.equal(requireBatch002ReleaseReady(structuredClone(m),m),true);
});
test('incomplete audit cannot substitute for approval',()=>{
 const m=make(10);m.tasks[8].execution={mode:'independent-audit',base};
 assert.throws(()=>requireBatch002ReleaseReady(structuredClone(m),m),/audit plan/);
});
for(const [name,change] of Object.entries({
 missingPosition:m=>m.tasks[1].position=3,wrongDependency:m=>m.tasks[1].dependsOn=[],
 duplicateAssignment:m=>m.tasks[1].assignmentId='011',
 unsupportedExecution:m=>delete m.tasks[0].execution,
 unauthorizedPath:m=>m.tasks[0].execution.edits[0].path='netlify/functions/crm.mjs',
 unauthorizedSpend:m=>m.policy.additionalSpend=1,
 production:m=>m.policy.productionAllowed=true,
 incompleteAcceptance:m=>m.tasks[0].acceptance='',
 zeroTasks:m=>m.tasks=[],
 wrongBatch:m=>m.batchId='903',
 verifyOnly:m=>m.tasks[0].execution={mode:'verify-only',base,suite:'notification-healthy'}
}))test('reject invalid flexible release '+name,()=>{
 const m=make(2);change(m);assert.throws(()=>requireBatch002ReleaseReady(structuredClone(m),m));
});
test('caller cannot change independently authorized objective, file or ID',()=>{
 const m=make(1);
 for(const key of ['objective','assignmentId']){
  const changed=structuredClone(m);changed.tasks[0][key]+=' alteration';
  assert.throws(()=>requireBatch002ReleaseReady(changed,m));
 }
 const changed=structuredClone(m);changed.tasks[0].execution.edits[0].path=css;
 assert.throws(()=>requireBatch002ReleaseReady(changed,m));
});
