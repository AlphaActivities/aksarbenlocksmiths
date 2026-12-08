import test from 'node:test';
import assert from 'node:assert/strict';
import {activationInstanceId,contiguousEngineeringAssignments} from './batch-identity.mjs';
test('new batch identities are stable and cannot collide with completed Batch 002',()=>{
 assert.equal(activationInstanceId('002'),'alpha-v2-activation-002-v1');
 assert.equal(activationInstanceId('0800'),'alpha-v2-activation-0800-v1');
 assert.equal(activationInstanceId('906'),'alpha-v2-activation-906-v2');
 assert.notEqual(activationInstanceId('0800'),activationInstanceId('0801'));
 for(const id of ['',2,'1','../002','2abc','0800/../../main','1234567'])
  assert.throws(()=>activationInstanceId(id),/Invalid immutable/);
});
test('300 assignments from engineering laboratory 8000 have no gaps',()=>{
 const ids=contiguousEngineeringAssignments({first:8000,count:300});
 assert.equal(ids[0],'8000');assert.equal(ids.at(-1),'8299');
 assert.equal(new Set(ids).size,300);
 for(let i=1;i<ids.length;i++)assert.equal(Number(ids[i]),Number(ids[i-1])+1);
 for(const count of [0,301,-1,1.5])assert.throws(()=>contiguousEngineeringAssignments({first:8000,count}));
});
