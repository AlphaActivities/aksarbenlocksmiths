import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateOvernightTick,validateOvernightWindow} from './overnight-execution-window.mjs';

const start=Date.parse('2026-12-09T04:00:00Z');
const end=Date.parse('2026-12-09T12:00:00Z');
const digest='a'.repeat(64);
function fixture(count=1000){
 const tasks=Array.from({length:count},(_,i)=>({
  position:i+1,assignmentId:String(i+8000).padStart(4,'0'),
  dependencies:i?[i]:[],status:'queued',attempts:0
 }));
 const checkpoint={version:1,batchId:'0800',manifestDigest:digest,tasks,
  window:{startsAt:'2026-12-09T04:00:00Z',endsAt:'2026-12-09T12:00:00Z'},
  maxAttemptsPerTask:3,remainingOperations:3000,
  maxSpendCents:0,spentCents:0,productionAllowed:false,liveCustomerWritesAllowed:false};
 const authorization={verified:true,batchId:'0800',manifestDigest:digest,revoked:false,
  productionAllowed:false,additionalSpend:0,expiresAt:end+10000,
  windowStart:start,windowEnd:end};
 return {checkpoint,authorization,now:start+1000};
}
const tick=x=>evaluateOvernightTick(x);
test('1,000 sequential tasks advance only after authentic verified digest receipts',()=>{
 const x=fixture();
 for(let i=0;i<x.checkpoint.tasks.length;i++){
  const action=tick(x);
  assert.deepEqual(action,{action:'claim',position:i+1,assignmentId:String(8000+i)});
  x.checkpoint.tasks[i]={...x.checkpoint.tasks[i],status:'verified',attempts:1,
   receipt:{verified:true,digest:'b'.repeat(64)}};
  x.checkpoint.remainingOperations--;
 }
 assert.deepEqual(tick(x),{action:'complete',completed:1000});
});
test('crash recovery never duplicates a running lease',()=>{
 const x=fixture(2);
 x.checkpoint.tasks[0]={...x.checkpoint.tasks[0],status:'running',attempts:1,lease:'lease-owned-by-durable-db'};
 assert.deepEqual(tick(x),{action:'reconcile',position:1,reason:'existing-durable-lease'});
 const restored=structuredClone(x);
 assert.deepEqual(tick(restored),tick(x));
 restored.checkpoint.tasks[1]={...restored.checkpoint.tasks[1],status:'running',lease:'another-lease'};
 assert.throws(()=>tick(restored),/Concurrent assignment leases/);
});
test('zero budget, unsigned grant, revocation and production escalation fail closed',()=>{
 const checks=[['remainingOperations',0,'operation-budget']];
 for(const [field,value,reason] of checks){
  const x=fixture(1);x.checkpoint[field]=value;assert.equal(tick(x).reason,reason);
 }
 for(const modification of [
  a=>a.verified=false,a=>a.revoked=true,a=>a.batchId='0801',a=>a.manifestDigest='c'.repeat(64),
  a=>a.additionalSpend=5,a=>a.productionAllowed=true,a=>a.expiresAt=start
 ]){
  const x=fixture(1);modification(x.authorization);
  assert.deepEqual(tick(x),{action:'pause',reason:'independent-authorization'});
 }
 for(const mutation of [
  c=>c.maxSpendCents=1,c=>c.spentCents=1,
  c=>c.productionAllowed=true,c=>c.liveCustomerWritesAllowed=true
 ]){
  const x=fixture(1);mutation(x.checkpoint);assert.throws(()=>tick(x),/Invalid bounded/);
 }
});
test('bounded time window preserves dates with explicit offsets',()=>{
 const x=fixture(1);
 x.now=start-1;assert.equal(tick(x).reason,'window-not-started');
 x.now=end;assert.equal(tick(x).reason,'window-ended');
 assert.equal(validateOvernightWindow({startsAt:'2026-12-08T20:00:00-08:00',endsAt:'2026-12-09T04:00:00-08:00'}).start,start);
 for(const w of [
  {startsAt:'2026-12-09',endsAt:'2026-12-09T12:00:00Z'},
  {startsAt:'2026-12-09T04:00:00Z',endsAt:'2026-12-09T04:00:00Z'},
  {startsAt:'2026-12-09T04:00:00Z',endsAt:'2026-12-10T23:00:00Z'}
 ])assert.throws(()=>validateOvernightWindow(w),/bounded explicit/);
});
test('retry requires trusted backoff and never bypasses attempt limit',()=>{
 const x=fixture(2);const t=x.checkpoint.tasks[0];
 t.status='retryable';t.attempts=1;t.retryAfter=start+5000;
 assert.equal(tick(x).reason,'retry-backoff');
 x.now=start+5000;assert.equal(tick(x).action,'retry');
 t.retryAfter=end+1;assert.equal(tick(x).reason,'retry-outside-window');
 t.retryAfter=start;t.attempts=3;assert.equal(tick(x).reason,'retry-limit');
 t.status='blocked';assert.equal(tick(x).reason,'blocked');
});
test('invalid unverified completion and broken numbering are never accepted',()=>{
 for(const mutation of [
  x=>x.checkpoint.tasks[0].status='verified',
  x=>{x.checkpoint.tasks[0].status='verified';x.checkpoint.tasks[0].receipt={verified:true,digest:'fake'}},
  x=>x.checkpoint.tasks[1].assignmentId='8003',
  x=>x.checkpoint.tasks[0].assignmentId='011',
  x=>x.checkpoint.tasks[1].dependencies=[2],
  x=>x.checkpoint.tasks[1].dependencies=[1,1],
  x=>x.checkpoint.tasks[0].attempts=5
 ]){
  const x=fixture(2);mutation(x);assert.throws(()=>tick(x),/Invalid ordered or unverified/);
 }
});
test('never processes more than 1,000 assignments',()=>{
 const x=fixture(1001);assert.throws(()=>tick(x),/Invalid bounded/);
});

test('checkpoint window must exactly match independently verified signed grant',()=>{
 for(const modify of [
  a=>delete a.windowStart,
  a=>a.windowStart=start+1,
  a=>a.windowEnd=end-1,
  a=>a.windowEnd=end+17*3600000,
  a=>a.windowEnd=a.expiresAt+1
 ]){
  const x=fixture(1);modify(x.authorization);
  assert.deepEqual(tick(x),{action:'pause',reason:'independent-authorization'});
 }
 const x=fixture(1);x.checkpoint.window.endsAt='2026-12-09T11:00:00Z';
 assert.deepEqual(tick(x),{action:'pause',reason:'independent-authorization'});
});
