import test from 'node:test';
import assert from 'node:assert/strict';
import {requireBatch002ReleaseReady} from './batch002-release-gate.mjs';
const base='a'.repeat(40),path='src/admin/Settings.tsx';
function fixture(){
 return {batchId:'002',client:'mike',policy:{additionalSpend:0,productionAllowed:false,noLiveCustomerDataWrites:true,stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,autonomousExecutionRequired:true},
 tasks:Array.from({length:10},(_,i)=>({
 position:i+1,assignmentId:String(i+11).padStart(3,'0'),objective:'Synthetic test objective '+(i+1),
 acceptance:'Synthetic independent acceptance '+(i+1),dependsOn:i?[i]:[],
 execution:{mode:'approved-edits',base,edits:[{path:i===2?'public/admin/sw.js':i===3?'src/admin/api.ts':i===4?'src/admin/api.ts':i===5?'src/admin/Settings.tsx':i===7?'src/admin/Settings.tsx':i===8?'src/admin/Settings.tsx':i===9?'src/admin/Settings.tsx':path,before:'old unique anchor '+(i+1),after:'replacement '+(i+1)}]}
 }))};
}
test('reject purported full batch approval while audit tasks lack independent evidence-only mode',()=>{
 const approved=fixture();
 assert.throws(()=>requireBatch002ReleaseReady(structuredClone(approved),approved),/scope/);
});
test('first task must have authoritative 011 identifier',()=>{
 const approved=fixture();approved.tasks[0].assignmentId='999';
 assert.throws(()=>requireBatch002ReleaseReady(structuredClone(approved),approved),/identity/);
});
for(const [name,change] of Object.entries({
 missingTask:m=>m.tasks.pop(),
 wrongDependency:m=>m.tasks[2].dependsOn=[1],
 duplicateAssignment:m=>m.tasks[9].assignmentId='012',
 unsupportedExecution:m=>delete m.tasks[5].execution,
 unauthorizedPath:m=>m.tasks[4].execution.edits[0].path='package.json',
 unauthorizedSpend:m=>m.policy.additionalSpend=1,
 permissionToDeploy:m=>m.policy.productionAllowed=true,
 incompleteAcceptance:m=>m.tasks[3].acceptance='',
 zeroTasks:m=>m.tasks=[],
 unexpectedId:m=>m.batchId='903'
}))test('reject invalid Batch 002 release '+name,()=>{
 const approved=fixture();change(approved);
 assert.throws(()=>requireBatch002ReleaseReady(structuredClone(approved),approved));
});
test('caller cannot silently change assignment ID',()=>{
 const approved=fixture(),incoming=structuredClone(approved);
 incoming.tasks[1].assignmentId='999';
 assert.throws(()=>requireBatch002ReleaseReady(incoming,approved));
});
test('a bounded AI anchor remains constrained to its specific numbered task file',()=>{
 const approved=fixture();approved.tasks[2].execution={mode:'scoped-ai-anchor',base,path,anchor:'const registration = await navigator.serviceWorker.ready;',maxReplacementChars:500};
 assert.throws(()=>requireBatch002ReleaseReady(structuredClone(approved),approved),/scope/);
});

test('isolated browser verification cannot release a real Batch 002 client assignment',()=>{
 const approved=fixture();
 approved.tasks[0].execution={mode:'verify-only',base,suite:'notification-healthy'};
 assert.throws(()=>requireBatch002ReleaseReady(structuredClone(approved),approved),/cannot be completed by a verification-only browser fixture/);
});
test('reject verification plan with unapproved scenario',()=>{
 const approved=fixture();
 approved.tasks[0].execution={mode:'verify-only',base,suite:'arbitrary'};
 assert.throws(()=>requireBatch002ReleaseReady(structuredClone(approved),approved),/verification-only plan/);
});
test('reject verification plan containing publication instructions',()=>{
 const approved=fixture();
 approved.tasks[0].execution={mode:'verify-only',base,suite:'notification-healthy',publish:true};
 assert.throws(()=>requireBatch002ReleaseReady(structuredClone(approved),approved),/verification-only plan/);
});
test('reject unsupported verification source',()=>{
 const approved=fixture();
 approved.tasks[0].execution={mode:'verify-only',base:'wrong',suite:'notification-healthy'};
 assert.throws(()=>requireBatch002ReleaseReady(structuredClone(approved),approved),/verification-only plan/);
});
