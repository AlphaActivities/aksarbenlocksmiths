import test from 'node:test';
import assert from 'node:assert/strict';
import {makeOvernightClaimPorts} from './overnight-claim-postgres.mjs';
const env={ALPHA_V2_QUEUE:{connectionString:'postgres://private.invalid/unused'}};
const hash='f'.repeat(64);
function fixture(){
 const calls=[],factory=(connection,options)=>{
  assert.equal(connection,env.ALPHA_V2_QUEUE.connectionString);
  assert.equal(options.prepare,false);
  const sql=async(strings,...values)=>{
   const statement=strings.join('?');
   calls.push({statement,values});
   if(statement.includes('overnight_finish_verified_0800'))
    return [{completion:{assignmentId:'8018',status:'verified',digest:hash,revision:2,leased:false}}];
   if(statement.includes('overnight_read_checkpoint'))
    return [{batch_id:'0800',checkpoint:{batchId:'0800',revision:10}}];
   if(statement.includes('overnight_claim_expected'))
    return [{state:'claimed',batch_id:'0800',manifest_digest:hash,task_position:1,lease:'verified-durable-lease'}];
   if(statement.includes('overnight_reconcile_lease'))
    return [{batch_id:'0800',task_position:1,status:'running'}];
   throw Error('Unapproved statement');
  };
  sql.end=async()=>calls.push({closed:true});
  return sql;
 };
 const input={batchId:'0800',manifestDigest:hash,expectedRevision:1,
  position:1,assignmentId:'8000',mode:'claim',maxSpendCents:0,productionAllowed:false};
 return {calls,factory,input};
}
test('disabled private adapter refuses all database writes',async()=>{
 const x=fixture(),p=makeOvernightClaimPorts({env,postgresFactory:x.factory});
 await assert.rejects(p.claimExpected(x.input),/disabled/);
 assert.deepEqual(x.calls,[]);
});
test('bounded atomic database claim verifies private receipt',async()=>{
 const x=fixture(),p=makeOvernightClaimPorts({env,postgresFactory:x.factory,enabled:true});
 assert.deepEqual(await p.claimExpected(x.input),
  {state:'claimed',batchId:'0800',manifestDigest:hash,position:1,lease:'verified-durable-lease'});
 assert(x.calls[0].statement.includes('engine_v2.overnight_claim_expected'));
 assert.equal(x.calls[0].values.length,6);
 assert.equal(x.calls.at(-1).closed,true);
});
test('lease read uses only bounded protected reconciliation function',async()=>{
 const x=fixture(),p=makeOvernightClaimPorts({env,postgresFactory:x.factory,enabled:true});
 assert.deepEqual(await p.reconcileLease({batchId:'0800',position:1}),
  {batchId:'0800',position:1,status:'running'});
 assert(x.calls[0].statement.includes('engine_v2.overnight_reconcile_lease'));
});
test('malformed or out of authorization scope submissions never reach SQL',async()=>{
 const mutate=[
  x=>x.batchId='002',x=>x.manifestDigest='unknown',x=>x.assignmentId='011',
  x=>x.mode='production',x=>x.maxSpendCents=1,x=>x.productionAllowed=true,
  x=>x.expectedRevision=-1,x=>x.position=1001
 ];
 const x=fixture(),p=makeOvernightClaimPorts({env,postgresFactory:x.factory,enabled:true});
 for(const fn of mutate){
  const data=structuredClone(x.input);fn(data);
  if(data.batchId==='002')data.batchId='../../002';
  await assert.rejects(p.claimExpected(data),/scope rejected/);
 }
 assert.deepEqual(x.calls,[]);
});
test('unavailable database connection fails closed without leaking credentials',()=>{
 assert.throws(()=>makeOvernightClaimPorts({env:{},postgresFactory:()=>{}}),/connection unavailable/);
});

test('checkpoint readback returns exact validated batch only',async()=>{
 const f=fixture(),p=makeOvernightClaimPorts({env,postgresFactory:f.factory,enabled:true});
 assert.deepEqual(await p.loadCheckpoint('0800'),{batchId:'0800',revision:10});
 assert.equal(f.calls[0].statement.includes('engine_v2.overnight_read_checkpoint'),true);
});
test('checkpoint readback refuses completed Batch 002',async()=>{
 const f=fixture(),p=makeOvernightClaimPorts({env,postgresFactory:f.factory,enabled:true});
 await assert.rejects(p.loadCheckpoint('002'),/scope rejected/);
 assert.equal(f.calls.length,0);
});

test('numeric and object batch identities fail before any SQL connection',async()=>{
 const f=fixture(),p=makeOvernightClaimPorts({env,postgresFactory:f.factory,enabled:true});
 for(const batchId of [800,null,undefined,{batchId:'0800'}]){
  await assert.rejects(p.loadCheckpoint(batchId),/scope rejected/);
  await assert.rejects(p.claimExpected({...f.input,batchId}),/scope rejected/);
  await assert.rejects(p.reconcileLease({batchId,position:1}),/scope rejected/);
 }
 for(const assignmentId of [8000,null,{id:'8000'}])
  await assert.rejects(p.claimExpected({...f.input,assignmentId}),/scope rejected/);
 assert.deepEqual(f.calls,[]);
});

test('verified completion port is limited to exact 8018 and the protected SQL function',async()=>{
 const f=fixture(),p=makeOvernightClaimPorts({env,postgresFactory:f.factory,enabled:true});
 const receipt={assignmentId:'8018',verified:true,digest:hash};
 const lease='11111111-2222-3333-4444-555555555555';
 const input={...f.input,assignmentId:'8018',lease,receipt};
 await assert.rejects(p.finishExpected({...input,batchId:'0801'}),/scope rejected/);
 await assert.rejects(p.finishExpected({...input,lease:'missing'}),/scope rejected/);
 assert.deepEqual(f.calls,[]);
 const off=makeOvernightClaimPorts({env,postgresFactory:f.factory});
 await assert.rejects(off.finishExpected(input),/disabled/);
 assert.deepEqual(f.calls,[]);
 assert.deepEqual(await p.finishExpected(input),{
  assignmentId:'8018',status:'verified',digest:hash,revision:2,leased:false
 });
 assert.match(f.calls[0].statement,/engine_v2.overnight_finish_verified_0800/);
 assert.deepEqual(f.calls[0].values,[hash,1,lease,JSON.stringify(receipt)]);
 assert.equal(f.calls.at(-1).closed,true);
});
