import test from 'node:test';
import assert from 'node:assert/strict';
import {dynamicQueue} from './trusted-runtime/dynamic-queue.mjs';
const manifest={batchId:'002',client:'mike',policy:{additionalSpend:0,productionAllowed:false,noLiveCustomerDataWrites:true,stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,autonomousExecutionRequired:true},tasks:[{position:1,objective:'Repair',acceptance:'Verified',dependsOn:[]}]};
function fixture(rows){const calls=[];const sql=async(strings,...values)=>{calls.push({query:strings.join('?'),values});return rows};sql.begin=async fn=>fn(sql);return {queue:dynamicQueue(sql,manifest),calls}}
test('approved submission',async()=>{const {queue,calls}=fixture([{accepted:true}]);await queue.submit(manifest);assert.equal(calls[0].values[0],'002')});
test('reject altered submission before SQL',async()=>{const {queue,calls}=fixture([]);await assert.rejects(queue.submit({...manifest,batchId:'003'}));assert.equal(calls.length,0)});
test('claim expected position',async()=>{const {queue}=fixture([{batch_id:'002',task_position:1,lease:'lease'}]);assert.equal((await queue.claimExpected(1)).position,1)});
test('reject mismatched claim',async()=>{const {queue}=fixture([{batch_id:'003',task_position:1,lease:'lease'}]);await assert.rejects(queue.claimExpected(1))});
test('idle claim',async()=>{const {queue}=fixture([]);assert.equal(await queue.claimExpected(1),null)});
test('reject out of range',async()=>{const {queue,calls}=fixture([]);await assert.rejects(queue.claimExpected(2));assert.equal(calls.length,0)});
test('finish verified claim',async()=>{const {queue}=fixture([{accepted:true}]);await queue.finish({batchId:'002',client:'mike',position:1,lease:'lease'},{status:'verified',evidence:'receipt'})});
test('reject missing evidence',async()=>{const {queue,calls}=fixture([]);await assert.rejects(queue.finish({batchId:'002',client:'mike',position:1,lease:'lease'},{status:'verified',evidence:''}));assert.equal(calls.length,0)});
test('reject stale completion',async()=>{const {queue}=fixture([{accepted:false}]);await assert.rejects(queue.finish({batchId:'002',client:'mike',position:1,lease:'lease'},{status:'verified',evidence:'receipt'}))});

test('repeated identical submission does not claim or finish',async()=>{
 const {queue,calls}=fixture([{accepted:true}]);
 await queue.submit(manifest);await queue.submit(structuredClone(manifest));
 assert.equal(calls.length,2);
 assert.ok(calls.every(c=>c.query.includes('dynamic_submit')));
 assert.deepEqual(calls[0].values,calls[1].values);
});
test('duplicate claimant cannot acquire an already claimed position',async()=>{
 let claimed=false;
 const sql=async(strings,...values)=>{
  assert.ok(strings.join('?').includes('dynamic_claim'));
  if(claimed)return [];
  claimed=true;return [{batch_id:'002',task_position:1,lease:'first-lease'}];
 };
 sql.begin=async fn=>fn(sql);
 const queue=dynamicQueue(sql,manifest);
 const results=await Promise.all([queue.claimExpected(1),queue.claimExpected(1)]);
 assert.equal(results.filter(Boolean).length,1);
 assert.equal(results.find(Boolean).lease,'first-lease');
});
test('changed objective cannot reuse an approved batch identifier',async()=>{
 const {queue,calls}=fixture([{accepted:true}]);
 const changed=structuredClone(manifest);changed.tasks[0].objective='Different objective';
 await assert.rejects(queue.submit(changed));assert.equal(calls.length,0);
});
