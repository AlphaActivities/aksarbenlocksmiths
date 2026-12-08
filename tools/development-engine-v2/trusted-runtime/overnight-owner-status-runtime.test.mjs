import test from 'node:test';
import assert from 'node:assert/strict';
import {makePrivateOvernightOwnerStatus} from './overnight-owner-status-runtime.mjs';

const env={ALPHA_V2_QUEUE:{connectionString:'postgres://private.invalid/unused'}};
const row={batch_id:'0800',revision:'7',enabled:false,total_tasks:1,
 queued_tasks:1,running_tasks:0,verified_tasks:0,retryable_tasks:0,
 blocked_tasks:0,updated_at:'2026-12-07T22:00:00Z'};
function fixture({authorized=true,rows=[row]}={}){
 const events=[];
 const postgresFactory=(connection,opts)=>{
  events.push('connect');assert.equal(connection,env.ALPHA_V2_QUEUE.connectionString);
  assert.equal(opts.prepare,false);
  const sql=async(strings,...args)=>{
   events.push('query');assert(strings.join('?').includes('engine_v2.overnight_status_summary'));
   assert.deepEqual(args,['0800']);return rows;
  };
  sql.end=async()=>events.push('close');
  return sql;
 };
 const requireOwner=async()=>{events.push('auth');return authorized};
 return {events,postgresFactory,requireOwner};
}
test('authenticated owner receives safe aggregate through actual SQL adapter',async()=>{
 const x=fixture();const p=makePrivateOvernightOwnerStatus({env,...x});
 assert.deepEqual(await p.readStatus('0800'),{batchId:'0800',state:'disabled',revision:7,
  total:1,queued:1,running:0,verified:0,retryable:0,blocked:0,
  productionAllowed:false,additionalSpendCents:0});
 assert.deepEqual(x.events,['auth','connect','query','close']);
});
test('owner authentication failure opens no database connection',async()=>{
 const x=fixture({authorized:false});const p=makePrivateOvernightOwnerStatus({env,...x});
 await assert.rejects(p.readStatus('0800'),/Owner authentication required/);
 assert.deepEqual(x.events,['auth']);
});
test('invalid scope cannot even call private owner verifier',async()=>{
 const x=fixture();const p=makePrivateOvernightOwnerStatus({env,...x});
 for(const batchId of ['002',800,'not-a-batch',null])
  await assert.rejects(p.readStatus(batchId),/inputs unavailable/);
 assert.deepEqual(x.events,[]);
});
test('no registration returns no tasks and no secret fields',async()=>{
 const x=fixture({rows:[]});const p=makePrivateOvernightOwnerStatus({env,...x});
 assert.deepEqual(await p.readStatus('0800'),{batchId:'0800',state:'not-registered',
  total:0,verified:0,productionAllowed:false});
 assert.deepEqual(x.events,['auth','connect','query','close']);
});
test('unsafe bigint revision and running disabled state are rejected after SQL close',async()=>{
 for(const bad of [{...row,revision:'9007199254740992'},
  {...row,running_tasks:1,queued_tasks:0}]){
  const x=fixture({rows:[bad]});const p=makePrivateOvernightOwnerStatus({env,...x});
  await assert.rejects(p.readStatus('0800'),/Untrusted overnight status/);
  assert.deepEqual(x.events,['auth','connect','query','close']);
 }
});
test('missing verified owner or database credentials cannot construct private reader',()=>{
 const f=fixture();
 assert.throws(()=>makePrivateOvernightOwnerStatus({env,postgresFactory:f.postgresFactory}),/verifier unavailable/);
 assert.throws(()=>makePrivateOvernightOwnerStatus({env:{},...f}),/binding missing/);
 assert.deepEqual(f.events,[]);
});
