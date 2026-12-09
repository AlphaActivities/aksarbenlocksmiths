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
  {maxTasks:1001},{firstAssignmentId:7999},{batchId:'../../0800'},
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

test('protected 8018 signing receipt remains a disabled registration review only',()=>{
 const pkg=JSON.parse(readFileSync(new URL('./requests/overnight-0800-disabled-registration.review.json',import.meta.url),'utf8'));
 const plan=JSON.parse(readFileSync(new URL('./requests/overnight-0800-assignment-8018.proposed.json',import.meta.url),'utf8'));
 assert.equal(pkg.status,'signed-grant-published-registration-disabled-only');
 assert.equal(pkg.signerPublicationCommit,'bd0a41001e20133e9f1274b17ccbc6848ab29873');
 assert.equal(pkg.signingRunId,47997107764);
 assert.equal(pkg.batchId,plan.technicalBatchId);
 assert.equal(pkg.assignmentId,plan.plannedAssignmentId);
 assert.equal(pkg.enabled,false);
 assert.equal(pkg.productionAllowed,false);
 assert.equal(pkg.maxSpendCents,0);
 assert.deepEqual(pkg.allowedFiles,['src/admin/admin.css']);
 assert.equal(pkg.sourceCommit,plan.sourceCommit);
 assert.equal(pkg.manifest.batchId,'0800');
 assert.equal(pkg.manifest.client,'mike');
 assert.equal(pkg.manifest.tasks.length,1);
 assert.equal(pkg.manifest.tasks[0].position,1);
 assert.equal(pkg.manifest.tasks[0].assignmentId,'8018');
 assert.deepEqual(pkg.manifest.tasks[0].execution,plan.request.tasks[0].execution);
 assert.equal(pkg.manifest.tasks[0].acceptance,plan.request.tasks[0].acceptance);
 assert.equal(pkg.manifest.tasks[0].objective,plan.request.tasks[0].objective);
 assert.deepEqual(pkg.manifest.tasks[0].dependsOn,[]);
 assert.deepEqual(pkg.manifest.policy,{additionalSpend:0,productionAllowed:false,
  stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,
  noLiveCustomerDataWrites:true,autonomousExecutionRequired:true});
 assert.equal(pkg.window.startsAt,'2026-12-08T06:00:00.000Z');
 assert.equal(pkg.window.endsAt,'2026-12-08T20:00:00.000Z');
 assert(!Object.hasOwn(pkg,'authorizationGranted'));
 assert(!Object.hasOwn(pkg,'runNow'));
});
