import test from 'node:test';
import assert from 'node:assert/strict';
import {assertRegisteredOvernightCheckpoint,makeRegisteredCheckpointPorts} from './overnight-checkpoint-guard.mjs';
const digest='a'.repeat(64),commit='b'.repeat(40);
const fixture=()=>({
 checkpoint:{version:1,revision:0,batchId:'0800',manifestDigest:digest,approvalCommit:commit,tasks:[{position:1}],productionAllowed:false,liveCustomerWritesAllowed:false,maxSpendCents:0},
 registration:{batchId:'0800',manifestDigest:digest,taskCount:1,registrationVerified:true,approvalCommit:commit}
});
test('bound checkpoint requires exact independent durable registration',()=>{const x=fixture();assert.equal(assertRegisteredOvernightCheckpoint(x.checkpoint,x.registration),true)});
test('never accepts stale unregistered or unsafe checkpoint',()=>{
 const changes=[
 x=>x.registration.batchId='0801',
 x=>x.registration.manifestDigest='c'.repeat(64),
 x=>x.registration.taskCount=2,
 x=>x.registration.registrationVerified=false,
 x=>x.registration.approvalCommit='invalid',
 x=>x.checkpoint.productionAllowed=true,
 x=>x.checkpoint.liveCustomerWritesAllowed=true,
 x=>x.checkpoint.maxSpendCents=1,
 x=>x.checkpoint.tasks=[],
 x=>x.checkpoint.batchId='002',
 x=>x.checkpoint.approvalCommit='e'.repeat(40),
 x=>x.checkpoint.revision=-1,
 x=>x.checkpoint.revision=1.5,
 x=>delete x.checkpoint.revision
 ];
 for(const change of changes){const x=fixture();change(x);assert.throws(()=>assertRegisteredOvernightCheckpoint(x.checkpoint,x.registration),/not bound/)}
});
test('read only checkpoint port returns separately registered receipt',async()=>{
 const x=fixture(),calls=[];
 const p=makeRegisteredCheckpointPorts({
  readCheckpoint:async id=>{calls.push('checkpoint:'+id);return x.checkpoint},
  readRegistered:async({batchId})=>{calls.push('registered:'+batchId);return x.registration}
 });
 const v=await p.loadCheckpoint('0800');
 assert.equal(v.batchId,'0800');
 assert.deepEqual(calls,['checkpoint:0800','registered:0800']);
 await assert.rejects(p.loadCheckpoint('002'),/invalid/);
});

test('registered checkpoint reader accepts exactly a string batch id and does not leak into cross batch reads',async()=>{
 const x=fixture(),calls=[];
 const p=makeRegisteredCheckpointPorts({
  readCheckpoint:async batchId=>{calls.push('checkpoint:'+batchId);return x.checkpoint},
  readRegistered:async({batchId})=>{calls.push('registered:'+batchId);return x.registration}
 });
 for(const invalid of [undefined,null,800,'0800/other','002',{'batchId':'0800'}])
  await assert.rejects(p.loadCheckpoint(invalid),/identity invalid/);
 assert.deepEqual(calls,[]);
 const result=await p.loadCheckpoint('0800');
 assert.equal(result.batchId,'0800');
 assert.deepEqual(calls,['checkpoint:0800','registered:0800']);
});

test('registered checkpoint wrapper returns the exact checkpoint expected by overnight controller',async()=>{
 const x=fixture();const p=makeRegisteredCheckpointPorts({
  readCheckpoint:async()=>x.checkpoint,readRegistered:async()=>x.registration
 });
 const loaded=await p.loadCheckpoint('0800');
 assert.strictEqual(loaded,x.checkpoint);
 assert.equal(loaded.batchId,'0800');
 assert.equal(loaded.version,1);
 assert(!Object.hasOwn(loaded,'registration'));
});
