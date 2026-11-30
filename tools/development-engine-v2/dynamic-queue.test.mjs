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
