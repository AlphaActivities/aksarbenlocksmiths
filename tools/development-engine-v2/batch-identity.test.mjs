import test from 'node:test';
import assert from 'node:assert/strict';
import {activationInstanceId,contiguousEngineeringAssignments,engineeringLabTestReference,overnightAssignmentReference,auditEngineeringLabAliases} from './batch-identity.mjs';
test('new batch identities are stable and cannot collide with completed Batch 002',()=>{
 assert.equal(activationInstanceId('002'),'alpha-v2-activation-002-v1');
 assert.equal(activationInstanceId('0800'),'alpha-v2-activation-0800-v1');
 assert.equal(activationInstanceId('906'),'alpha-v2-activation-906-v2');
 assert.notEqual(activationInstanceId('0800'),activationInstanceId('0801'));
 for(const id of ['',2,'1','../002','2abc','0800/../../main','1234567'])
  assert.throws(()=>activationInstanceId(id),/Invalid immutable/);
});
test('300 overnight assignments from 8000 have no gaps',()=>{
 const ids=contiguousEngineeringAssignments({first:8000,count:300});
 assert.equal(ids[0],'8000');assert.equal(ids.at(-1),'8299');
 assert.equal(new Set(ids).size,300);
 for(let i=1;i<ids.length;i++)assert.equal(Number(ids[i]),Number(ids[i-1])+1);
 for(const count of [0,1001,-1,1.5])assert.throws(()=>contiguousEngineeringAssignments({first:8000,count}));
});

test('live historical laboratory test aliases 8000 through 8017 remain traceable to batches 900 through 917',()=>{
 const batchIds=Array.from({length:18},(_,i)=>String(900+i));
 const audit=auditEngineeringLabAliases(batchIds);
 assert.equal(audit.count,18);
 assert.equal(audit.occupiedLabDisplayIds[0],'8000');
 assert.equal(audit.occupiedLabDisplayIds.at(-1),'8017');
 assert.deepEqual(audit.missingLabDisplayIds,[]);
 assert.equal(audit.nextLabDisplayId,'8018');
 assert.deepEqual(engineeringLabTestReference('915'),{
  kind:'engineering-lab-test',technicalBatchId:'915',displayId:'8015',
  canonicalKey:'lab-batch:915',label:'Lab Test 8015'
 });
});
test('lab test 8000 and overnight assignment 8000 have distinct canonical identities',()=>{
 const lab=engineeringLabTestReference('900');
 const assignment=overnightAssignmentReference('8000');
 assert.equal(lab.displayId,assignment.displayId);
 assert.notEqual(lab.canonicalKey,assignment.canonicalKey);
 assert.notEqual(lab.label,assignment.label);
 assert.notEqual(lab.kind,assignment.kind);
});
test('historical aliases reject duplicate, missing, and ambiguous batch IDs',()=>{
 assert.deepEqual(auditEngineeringLabAliases(['900','902']).missingLabDisplayIds,['8001']);
 assert.throws(()=>auditEngineeringLabAliases(['900','900']),/Duplicate/);
 for(const value of ['0800','8000','901 ','899','1000',900,null])
  assert.throws(()=>engineeringLabTestReference(value),/identity/);
 for(const value of ['08000','7999','8000.0','+8000',8000,'abc'])
  assert.throws(()=>overnightAssignmentReference(value),/identity/);
 assert.equal(auditEngineeringLabAliases([]).nextLabDisplayId,'8000');
 assert.equal(auditEngineeringLabAliases(['999']).nextLabDisplayId,null);
});
