import test from 'node:test';
import assert from 'node:assert/strict';
import {compileOvernightIntake} from './overnight-signed-intake.mjs';
import {readFileSync} from 'node:fs';
import {prepareAssignmentDraft} from './assignment-intake-draft.mjs';
import {auditEngineeringLabAliases,overnightAssignmentReference} from './batch-identity.mjs';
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

test('Mike staging proposal follows historical lab 8000 to 8017 without publishing or execution',()=>{
 const proposed=JSON.parse(readFileSync(new URL('./requests/overnight-0800-assignment-8018.proposed.json',import.meta.url),'utf8'));
 const lab=auditEngineeringLabAliases(Array.from({length:18},(_,i)=>String(900+i)));
 assert.equal(proposed.status,'draft-only');
 assert.equal(proposed.kind,'overnight-assignment');
 assert.equal(proposed.plannedAssignmentId,lab.nextLabDisplayId);
 assert(!lab.occupiedLabDisplayIds.includes(proposed.plannedAssignmentId));
 assert.equal(overnightAssignmentReference(proposed.plannedAssignmentId).label,'Assignment 8018');
 assert.equal(proposed.requiresProtectedSoloOwnerApproval,true);
 assert.equal(proposed.requiresVerifiedDurableRegistration,true);
 assert.equal(proposed.stagingOnly,true);
 assert.equal(proposed.productionAllowed,false);
 assert.equal(proposed.additionalSpend,0);
 assert.equal(proposed.sourceRef,'preview/cloudflare');
 assert.match(proposed.sourceCommit,/^[a-f0-9]{40}$/);
 const prepared=prepareAssignmentDraft(proposed.request);
 assert.equal(prepared.status,'draft-only');
 assert.equal(prepared.authorizationRequired,true);
 assert.equal(prepared.manifest.batchId,'0800');
 assert.equal(prepared.manifest.tasks.length,1);
 const edit=prepared.manifest.tasks[0].execution.edits[0];
 assert.equal(prepared.manifest.tasks[0].execution.base,proposed.sourceCommit);
 assert.equal(edit.path,'src/admin/admin.css');
 const source=readFileSync(new URL('../../src/admin/admin.css',import.meta.url),'utf8');
 assert.equal(source.split(edit.before).length-1,1);
 assert(!source.includes(edit.after));
 assert.equal(edit.before.replace('3px','5px'),edit.after);
 assert.equal(prepared.manifest.policy.productionAllowed,false);
 assert.equal(prepared.manifest.policy.additionalSpend,0);
});
