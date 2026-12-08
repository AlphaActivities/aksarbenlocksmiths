import test from 'node:test';
import assert from 'node:assert/strict';
import {compileOvernightIntake} from './overnight-signed-intake.mjs';
const base={batchId:'0800',repository:'AlphaActivities/aksarbenlocksmiths',objective:'Improve the private admin navigation while maintaining client safety',baseCommit:'a'.repeat(64),sourcePaths:['src/admin/main.tsx','src/admin/admin.css'],window:{startsAt:'2026-12-09T04:00:00Z',endsAt:'2026-12-09T12:00:00Z'},maxTasks:300,firstAssignmentId:8000,policy:{additionalSpend:0,productionAllowed:false,liveCustomerDataWritesAllowed:false}};
test('unsigned intake plans 300 consecutive IDs but grants no execution rights',()=>{
 const p=compileOvernightIntake(base);
 assert.equal(p.plannedAssignmentIds.length,300);
 assert.equal(p.plannedAssignmentIds.at(-1),'8299');
 assert.equal(p.status,'draft-only');
 assert.equal(p.registrationAllowed,false);
 assert.equal(p.signingRequired,true);
 assert.equal(p.workflowInstanceId,'alpha-v2-activation-0800-v1');
 assert.equal(p.durationMs,28800000);
});
test('reject file escapes, duplicate paths, spending, production and invalid windows',()=>{
 const invalid=[
  {sourcePaths:['../secrets']},{sourcePaths:['src/admin/main.tsx','src/admin/main.tsx']},
  {sourcePaths:['src/.private/password']},{policy:{...base.policy,additionalSpend:1}},
  {policy:{...base.policy,productionAllowed:true}},
  {policy:{...base.policy,liveCustomerDataWritesAllowed:true}},
  {window:{startsAt:'2026-12-09',endsAt:'2026-12-09T12:00:00Z'}},
  {maxTasks:301},{firstAssignmentId:7999},{batchId:'../../0800'},
  {repository:'https://example.com/client'}, {objective:'short'}
 ];
 for(const change of invalid)assert.throws(()=>compileOvernightIntake({...base,...change}));
});
