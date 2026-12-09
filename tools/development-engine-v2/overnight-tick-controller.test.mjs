import test from 'node:test';
import assert from 'node:assert/strict';
import {runOvernightTick} from './overnight-tick-controller.mjs';
const digest='d'.repeat(64),time=Date.parse('2026-12-09T05:00:00Z');
function fixture(count=2){
 const tasks=Array.from({length:count},(_,i)=>({position:i+1,
  assignmentId:String(8000+i),dependencies:i?[i]:[],status:'queued',attempts:0}));
 const checkpoint={version:1,revision:10,batchId:'0800',manifestDigest:digest,tasks,
  window:{startsAt:'2026-12-09T04:00:00Z',endsAt:'2026-12-09T12:00:00Z'},
  maxAttemptsPerTask:3,remainingOperations:3000,
  maxSpendCents:0,spentCents:0,productionAllowed:false,liveCustomerWritesAllowed:false};
 const authorization={verified:true,batchId:'0800',manifestDigest:digest,
  revoked:false,productionAllowed:false,additionalSpend:0,expiresAt:time+86400000,
  windowStart:Date.parse('2026-12-09T04:00:00Z'),windowEnd:Date.parse('2026-12-09T12:00:00Z')};
 const calls=[];
 const ports={
  loadCheckpoint:async batchId=>{calls.push('load');assert.equal(batchId,'0800');return structuredClone(checkpoint)},
  verifyIndependentGrant:async ({batchId,manifestDigest})=>{
   calls.push('grant');assert.equal(batchId,'0800');assert.equal(manifestDigest,digest);
   return structuredClone(authorization)
  },
  readClock:async()=>{calls.push('clock');return time},
  claimExpected:async args=>{
   calls.push('claim');assert.equal(args.maxSpendCents,0);
   assert.equal(args.productionAllowed,false);
   assert.equal(args.expectedRevision,checkpoint.revision);
   assert.equal(args.manifestDigest,digest);
   return {state:'claimed',batchId:'0800',manifestDigest:digest,
    position:args.position,lease:'durable-lease-'+args.position}
  },
  reconcileLease:async args=>{
   calls.push('reconcile');
   return {batchId:'0800',position:args.position,status:'running'}
  }
 };
 return {checkpoint,authorization,ports,calls};
}
test('one atomic claim and matching lease per tick',async()=>{
 const f=fixture();
 assert.deepEqual(await runOvernightTick({batchId:'0800',ports:f.ports}),
  {state:'claimed',batchId:'0800',position:1,assignmentId:'8000',lease:'durable-lease-1'});
 assert.deepEqual(f.calls,['load','grant','clock','claim']);
});
test('simulate 1000 durable sequential completions with exact receipts',async()=>{
 const f=fixture(1000);
 for(let i=0;i<1000;i++){
  const result=await runOvernightTick({batchId:'0800',ports:f.ports});
  assert.equal(result.position,i+1);
  assert.equal(result.state,'claimed');
  f.checkpoint.tasks[i]={...f.checkpoint.tasks[i],status:'verified',attempts:1,
   receipt:{verified:true,digest:'a'.repeat(64)}};
  f.checkpoint.revision++;
  f.checkpoint.remainingOperations--;
 }
 assert.deepEqual(await runOvernightTick({batchId:'0800',ports:f.ports}),
  {state:'complete',batchId:'0800',reason:null,position:null,completed:1000});
 assert.equal(f.calls.filter(x=>x==='claim').length,1000);
});
test('existing running task reconciles, never double claims',async()=>{
 const f=fixture();f.checkpoint.tasks[0]={...f.checkpoint.tasks[0],
  status:'running',attempts:1,lease:'durable-lease-1'};
 const result=await runOvernightTick({batchId:'0800',ports:f.ports});
 assert.deepEqual(result,{state:'reconciled',batchId:'0800',position:1,status:'running'});
 assert(!f.calls.includes('claim'));
});
test('collision from compare and swap pauses for reconciliation',async()=>{
 const f=fixture();
 f.ports.claimExpected=async()=>({state:'already-claimed'});
 const x=await runOvernightTick({batchId:'0800',ports:f.ports});
 assert.deepEqual(x,{state:'reconciled',batchId:'0800',position:1,status:'running',reason:'atomic-claim-collision'});
 assert.equal(f.calls.filter(x=>x==='reconcile').length,1);
});
test('independent permission denial cannot issue a claim',async()=>{
 const f=fixture();f.authorization.revoked=true;
 assert.equal((await runOvernightTick({batchId:'0800',ports:f.ports})).reason,'independent-authorization');
 assert(!f.calls.includes('claim'));
});
test('expired night window never claims a task',async()=>{
 const f=fixture();f.ports.readClock=async()=>Date.parse('2026-12-09T13:00:00Z');
 assert.equal((await runOvernightTick({batchId:'0800',ports:f.ports})).reason,'window-ended');
 assert(!f.calls.includes('claim'));
});
test('mismatched atomic receipt cannot be accepted as an assignment',async()=>{
 const f=fixture();f.ports.claimExpected=async()=>({
  state:'claimed',batchId:'0800',manifestDigest:'b'.repeat(64),
  position:1,lease:'unexpected'
 });
 await assert.rejects(runOvernightTick({batchId:'0800',ports:f.ports}),/claim receipt/);
});
test('missing checkpoint version fails before authorization or writes',async()=>{
 const f=fixture();delete f.checkpoint.revision;
 await assert.rejects(runOvernightTick({batchId:'0800',ports:f.ports}),/Versioned durable checkpoint/);
 assert.deepEqual(f.calls,['load']);
});
test('missing trusted runtime port fails before reading the database',async()=>{
 const f=fixture();delete f.ports.verifyIndependentGrant;
 await assert.rejects(runOvernightTick({batchId:'0800',ports:f.ports}),/trusted durable overnight ports/i);
 assert.equal(f.calls.length,0);
});

test('claim collision without independent lease proof fails closed',async()=>{
 const f=fixture();f.ports.claimExpected=async()=>({state:'already-claimed'});
 f.ports.reconcileLease=async()=>null;
 await assert.rejects(runOvernightTick({batchId:'0800',ports:f.ports}),/Conflicting durable assignment state unavailable/);
});

test('unscoped and completed legacy batches cannot even read trusted ports',async()=>{
 const f=fixture();
 for(const batchId of [undefined,null,'002','0800/other','08000x',808])
  await assert.rejects(runOvernightTick({batchId,ports:f.ports}),/batch identity required/);
 assert.deepEqual(f.calls,[]);
});
test('a mismatched durable checkpoint cannot authorize a different batch',async()=>{
 const f=fixture();
 f.ports.loadCheckpoint=async batchId=>{
  f.calls.push('load');assert.equal(batchId,'0800');
  return {...structuredClone(f.checkpoint),batchId:'0801'};
 };
 await assert.rejects(runOvernightTick({batchId:'0800',ports:f.ports}),/checkpoint unavailable/);
 assert.deepEqual(f.calls,['load']);
});
