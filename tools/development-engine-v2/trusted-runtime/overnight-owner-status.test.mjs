import test from 'node:test';
import assert from 'node:assert/strict';
import {readOvernightOwnerStatus} from './overnight-owner-status.mjs';
const row={batch_id:'0800',revision:2,enabled:false,
 total_tasks:3,queued_tasks:2,running_tasks:0,verified_tasks:1,
 retryable_tasks:0,blocked_tasks:0,updated_at:'2026-12-07T00:00:00Z'};
const fixture=()=>{
 const calls=[];
 const ports={requireOwner:async()=>{calls.push('owner');return true},
 readStatusSummary:async batch=>{calls.push('read:'+batch);return [structuredClone(row)]}};
 return {calls,ports};
};
test('owner sees bounded aggregate without leases, secrets or task evidence',async()=>{
 const {ports,calls}=fixture();
 const x=await readOvernightOwnerStatus({batchId:'0800',ports});
 assert.deepEqual(x,{batchId:'0800',state:'disabled',revision:2,
  total:3,queued:2,running:0,verified:1,retryable:0,blocked:0,
  productionAllowed:false,additionalSpendCents:0});
 assert.deepEqual(calls,['owner','read:0800']);
 assert(!JSON.stringify(x).includes('lease'));
});
test('unauthenticated reads never reach the database',async()=>{
 const f=fixture();f.ports.requireOwner=async()=>false;
 await assert.rejects(readOvernightOwnerStatus({batchId:'0800',ports:f.ports}),/Owner authentication/);
 assert.deepEqual(f.calls,[]);
});
test('no registered batch returns an explicit safe status',async()=>{
 const f=fixture();f.ports.readStatusSummary=async()=>[];
 assert.deepEqual(await readOvernightOwnerStatus({batchId:'0800',ports:f.ports}),
  {batchId:'0800',state:'not-registered',total:0,verified:0,productionAllowed:false});
});
test('reject wrong batch, excess running, count inconsistencies and extra fields',async()=>{
 for(const patch of [
  {batch_id:'0801'},{running_tasks:2},{verified_tasks:1001},
  {secret:'private'}, {total_tasks:299},{revision:-1},
  {total_tasks:0,queued_tasks:0,verified_tasks:0},
  {enabled:false,running_tasks:1,queued_tasks:1,verified_tasks:1}
 ]){
  const f=fixture();f.ports.readStatusSummary=async()=>[{...row,...patch}];
  await assert.rejects(readOvernightOwnerStatus({batchId:'0800',ports:f.ports}),/Untrusted overnight status/);
 }
});
test('legacy Batch 002 cannot be queried from new owner status endpoint',async()=>{
 const f=fixture();
 await assert.rejects(readOvernightOwnerStatus({batchId:'002',ports:f.ports}),/inputs unavailable/);
 assert.deepEqual(f.calls,[]);
});
test('multiple conflicting aggregate records fail closed',async()=>{
 const f=fixture();f.ports.readStatusSummary=async()=>[row,row];
 await assert.rejects(readOvernightOwnerStatus({batchId:'0800',ports:f.ports}),/status query failed/);
});

test('owner status refuses numeric batch IDs before authentication or querying',async()=>{
 const f=fixture();
 for(const id of [800,null,undefined,{batchId:'0800'}])
  await assert.rejects(readOvernightOwnerStatus({batchId:id,ports:f.ports}),/inputs unavailable/);
 assert.deepEqual(f.calls,[]);
});
