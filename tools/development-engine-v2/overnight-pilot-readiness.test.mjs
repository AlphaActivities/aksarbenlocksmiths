import test from 'node:test';
import assert from 'node:assert/strict';
import {readOvernightPilotReadiness} from './overnight-pilot-readiness.mjs';
const digest='a'.repeat(64),commit='b'.repeat(40),now=Date.parse('2026-12-09T05:00:00Z');
function fixture(){
 const calls=[];
 const registration={batchId:'0800',manifestDigest:digest,approvalCommit:commit,
  registrationVerified:true,taskCount:1,firstAssignmentId:8000,
  productionAllowed:false,additionalSpend:0};
 const grant={verified:true,batchId:'0800',manifestDigest:digest,revoked:false,
  productionAllowed:false,additionalSpend:0,expiresAt:now+3600000,taskCount:1,firstAssignmentId:8000,
  windowStart:now-1000,windowEnd:now+1000000};
 const checkpoint={batchId:'0800',manifestDigest:digest,approvalCommit:commit,
  enabled:true,revision:0,taskCount:1,productionAllowed:false,additionalSpend:0,
  windowStart:now-1000,windowEnd:now+1000000};
 const runner={privateDeploymentVerified:true,protectedRoleVerified:true,
  ownerControlsVerified:true,productionAllowed:false,additionalSpend:0};
 const ports={
  requireOwner:async()=>{calls.push('owner');return true},
  readClock:async()=>{calls.push('clock');return now},
  readRegistration:async()=>{calls.push('registration');return registration},
  verifyGrant:async()=>{calls.push('grant');return grant},
  readCheckpoint:async()=>{calls.push('checkpoint');return checkpoint},
  inspectRunner:async()=>{calls.push('runner');return runner}
 };
 return {calls,registration,grant,checkpoint,runner,ports};
}
const read=ports=>readOvernightPilotReadiness({batchId:'0800',ports});
test('owner authentication is mandatory before reading infrastructure evidence',async()=>{
 const f=fixture();f.ports.requireOwner=async()=>{f.calls.push('owner');return false};
 await assert.rejects(read(f.ports),/Owner authorization required/);
 assert.deepEqual(f.calls,['owner']);
});
test('invalid or legacy batch and missing read ports fail before any access',async()=>{
 const f=fixture();
 for(const b of ['002','080',808,'main','0800/evil','09999',null])
  await assert.rejects(readOvernightPilotReadiness({batchId:b,ports:f.ports}),/ports unavailable/);
 assert.deepEqual(f.calls,[]);
});
test('no signed registration fails before signer, database or worker access',async()=>{
 const f=fixture();f.ports.readRegistration=async()=>{f.calls.push('registration');return null};
 const r=await read(f.ports);assert.equal(r.reason,'registration-missing');
 assert.equal(r.canLaunch,false);assert.deepEqual(f.calls,['owner','clock','registration']);
});
test('registration identity, spending and scope never pass pilot readiness',async()=>{
 for(const mutate of [
  r=>r.manifestDigest='fake',r=>r.registrationVerified=false,
  r=>r.taskCount=1001,r=>r.productionAllowed=true,r=>r.additionalSpend=1,
  r=>r.approvalCommit='wrong'
 ]){
  const f=fixture();mutate(f.registration);
  assert.equal((await read(f.ports)).reason,'registration-invalid');
  assert(!f.calls.includes('grant'));
 }
});
test('revoked, expired or altered independent grants fail closed',async()=>{
 for(const mutate of [
  g=>g.revoked=true,g=>g.verified=false,g=>g.expiresAt=now,
  g=>g.batchId='0801',g=>g.additionalSpend=1,g=>g.productionAllowed=true,
  g=>g.manifestDigest='f'.repeat(64),g=>g.taskCount=0,
  g=>g.windowStart=now+1000,g=>g.windowEnd=now,
  g=>g.windowEnd=now+17*3600000
 ]){
  const f=fixture();mutate(f.grant);
  assert.equal((await read(f.ports)).reason,'independent-grant-unavailable');
  assert(!f.calls.includes('checkpoint'));
 }
});
test('dormant database checkpoint cannot appear pilot ready',async()=>{
 const f=fixture();f.checkpoint.enabled=false;
 const r=await read(f.ports);
 assert.equal(r.reason,'checkpoint-disabled-or-mismatched');
 assert.equal(r.canLaunch,false);assert(!f.calls.includes('runner'));
});
test('missing real protected runtime or owner controls prevents pilot readiness',async()=>{
 const f=fixture();f.runner.ownerControlsVerified=false;
 assert.equal((await read(f.ports)).reason,'private-runtime-not-ready');
});
test('all independently checked gates only allow protected review, never launch',async()=>{
 const f=fixture();const r=await read(f.ports);
 assert.deepEqual(r,{batchId:'0800',state:'protected-review-eligible',
  reason:null,readyForProtectedReview:true,canLaunch:false,
  totalTasks:1,productionAllowed:false,additionalSpendCents:0});
 assert.deepEqual(f.calls,['owner','clock','registration','grant','checkpoint','runner']);
 assert(!('signature' in r)&&!('lease' in r));
});

test('time bounded signer grant must cover the pilot instant',async()=>{
 const f=fixture();f.grant.windowStart=now+10000;
 const r=await read(f.ports);
 assert.equal(r.reason,'independent-grant-unavailable');
 assert.equal(r.canLaunch,false);
 assert(!f.calls.includes('checkpoint'));
});

test('pilot never reports ready if durable checkpoint window disagrees with signed grant',async()=>{
 for(const mutate of [
  c=>delete c.windowStart,
  c=>c.windowStart=now-999,
  c=>c.windowEnd=now+1000001,
  c=>c.windowEnd=NaN
 ]){
  const f=fixture();mutate(f.checkpoint);
  const r=await read(f.ports);
  assert.equal(r.reason,'checkpoint-disabled-or-mismatched');
  assert.equal(r.canLaunch,false);
  assert(!f.calls.includes('runner'));
 }
});

test('pilot readiness cannot hide assignment numbering changes behind task counts',async()=>{
 for(const alter of [
  f=>{f.registration.firstAssignmentId=7999},
  f=>{f.registration.firstAssignmentId=8001;f.grant.firstAssignmentId=8002},
  f=>{f.registration.firstAssignmentId=Number.MAX_SAFE_INTEGER;f.registration.taskCount=2},
  f=>{delete f.registration.firstAssignmentId}
 ]){
  const f=fixture();alter(f);
  const x=await read(f.ports);
  assert.equal(x.readyForProtectedReview,false);
  assert.equal(x.canLaunch,false);
  assert(!f.calls.includes('runner'));
 }
});
