import assert from 'node:assert/strict';
import test from 'node:test';
import {requireOvernight0800V4Instance} from './overnight-0800-v4-instance-guard.mjs';
const primary='alpha-v2-overnight-0800-v4';
const recovery='alpha-v2-overnight-0800-v4-recovery-1';
test('accept only exact original and single controlled recovery instance',()=>{
 for(const instanceId of [primary,recovery])
  assert.equal(requireOvernight0800V4Instance({instanceId,payload:{assignmentId:'8018'}}),true);
});
test('reject REST double encoded JSON payload, never claim',()=>{
 assert.throws(()=>requireOvernight0800V4Instance({instanceId:recovery,
  payload:JSON.stringify({assignmentId:'8018'})}),/Unapproved overnight v4/);
});
test('reject extra or missing payload properties and alternate assignment',()=>{
 for(const payload of [null,{},[],{assignmentId:8018},{assignmentId:'8018',client:'mike'},
  {assignmentId:'8019'},{assignmentId:'0800'}])
  assert.throws(()=>requireOvernight0800V4Instance({instanceId:recovery,payload}),/Unapproved overnight v4/);
});
test('reject arbitrary instance IDs, suffixes and malformed request',()=>{
 for(const instanceId of ['',undefined,primary+'-2',recovery+'-2','other-workflow'])
  assert.throws(()=>requireOvernight0800V4Instance({instanceId,payload:{assignmentId:'8018'}}),
   /Unapproved overnight v4/);
 assert.throws(()=>requireOvernight0800V4Instance(null),/Unapproved overnight v4/);
});
