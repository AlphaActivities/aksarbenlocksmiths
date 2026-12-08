import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,createHash,sign} from 'node:crypto';
import {verifyOvernightV3Grant} from './overnight-v3-verifier.mjs';
import {readOvernightPilotReadiness} from '../overnight-pilot-readiness.mjs';
const {privateKey,publicKey}=generateKeyPairSync('ed25519');
const expectedFingerprint=createHash('sha256').update(publicKey.export({type:'spki',format:'der'})).digest('hex');
const now=new Date('2026-12-08T06:00:00Z');
function fixture(){
 const grant={version:3,grantId:'mike-overnight-0800',
  repository:'AlphaActivities/aksarbenlocksmiths',client:'mike',batchId:'0800',
  allowedPaths:['src/admin/main.tsx','src/admin/admin.css'],
  allowedModes:['scoped-ai-multi','approved-edits'],maxTasks:300,
  firstAssignmentId:8000,sourceRef:'preview/cloudflare',
  sourceCommit:'b'.repeat(40),issuedAt:'2026-12-08T01:00:00Z',
  expiresAt:'2026-12-09T01:00:00Z',
  window:{startsAt:'2026-12-08T04:00:00Z',endsAt:'2026-12-08T12:00:00Z'},
  rules:{additionalSpend:0,productionAllowed:false,noLiveCustomerDataWrites:true,
   stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,autonomousExecutionRequired:true}
 };
 const entry={grant,signature:sign(null,Buffer.from(
  JSON.stringify(['alpha-v2-overnight',3,grant])),privateKey).toString('base64')};
 const registered={batchId:'0800',manifestDigest:'c'.repeat(64),
  approvalCommit:'d'.repeat(40),registrationVerified:true,taskCount:300,
  firstAssignmentId:8000,sourceCommit:'b'.repeat(40),
  sourceRef:'preview/cloudflare',allowedPaths:['src/admin/main.tsx']};
 return {entry,publicKey,ledger:{version:1,revokedIds:[]},
  signerCommit:registered.approvalCommit,registered,now,expectedFingerprint};
}
test('ephemeral signature permits private scope only with exact durable registration',()=>{
 const x=verifyOvernightV3Grant(fixture());
 assert.equal(x.verified,true);assert.equal(x.batchId,'0800');
 assert.equal(x.taskCount,300);assert.equal(x.firstAssignmentId,8000);
 assert.equal(x.productionAllowed,false);
 assert.equal(x.additionalSpend,0);
 assert.equal(x.windowStart,Date.parse('2026-12-08T04:00:00Z'));
 assert.equal(x.windowEnd,Date.parse('2026-12-08T12:00:00Z'));
});
test('persistent pinned key refuses unrecognized ephemeral test signing authority',()=>{
 const input=fixture();delete input.expectedFingerprint;
 assert.throws(()=>verifyOvernightV3Grant(input),/Independent overnight grant/);
});
test('expired, revoked, unauthorized and mismatched registration requests fail closed',()=>{
 const cases=[
  x=>x.ledger.revokedIds=['mike-overnight-0800'],
  x=>x.registered.registrationVerified=false,
  x=>x.registered.approvalCommit='f'.repeat(40),
  x=>x.registered.manifestDigest='bad',
  x=>x.registered.sourceCommit='e'.repeat(40),
  x=>x.registered.allowedPaths=['src/internal/secrets.ts'],
  x=>x.registered.taskCount=1001,
  x=>x.registered.firstAssignmentId=9000,
  x=>x.now=new Date('2026-12-08T14:00:00Z'),
  x=>x.ledger.revokedIds=[42],
  x=>x.entry.grant.rules.productionAllowed=true,
  x=>x.entry.grant.allowedPaths.push('.env'),
  x=>x.entry.grant.maxTasks=1001,
  x=>x.entry.grant.batchId='002',
  x=>x.entry.grant.allowUnknownPermission=true
 ];
 for(const modify of cases){
  const x=fixture();modify(x);
  assert.throws(()=>verifyOvernightV3Grant(x),/Independent overnight grant/);
 }
});
test('signature tampering, wrong signer context and identity mismatch are rejected',()=>{
 const x=fixture();x.entry.signature='a'.repeat(88);
 assert.throws(()=>verifyOvernightV3Grant(x),/Independent overnight grant/);
 const y=fixture();y.signerCommit='0'.repeat(40);
 assert.throws(()=>verifyOvernightV3Grant(y),/Independent overnight grant/);
});
test('v2 standing signature cannot authorize the new overnight domain',()=>{
 const x=fixture();x.entry.signature=sign(null,Buffer.from(
  JSON.stringify(['alpha-v2-standing-development',2,x.entry.grant])),privateKey).toString('base64');
 assert.throws(()=>verifyOvernightV3Grant(x),/Independent overnight grant/);
});

test('verified Ed25519 grant output composes with owner authenticated pilot eligibility',async()=>{
 const f=fixture();
 const verified=verifyOvernightV3Grant(f);
 const registration={...f.registered,productionAllowed:false,additionalSpend:0};
 const checkpoint={batchId:'0800',manifestDigest:f.registered.manifestDigest,
  approvalCommit:f.signerCommit,enabled:true,revision:0,taskCount:300,
  windowStart:verified.windowStart,windowEnd:verified.windowEnd,
  productionAllowed:false,additionalSpend:0};
 const ports={
  requireOwner:async()=>true,readClock:async()=>Number(f.now),
  readRegistration:async()=>registration,
  verifyGrant:async scope=>{
   assert.deepEqual(scope,{batchId:'0800',manifestDigest:registration.manifestDigest,
    approvalCommit:registration.approvalCommit});
   return verified;
  },
  readCheckpoint:async()=>checkpoint,
  inspectRunner:async()=>({privateDeploymentVerified:true,
   protectedRoleVerified:true,ownerControlsVerified:true,
   productionAllowed:false,additionalSpend:0})
 };
 const readiness=await readOvernightPilotReadiness({batchId:'0800',ports});
 assert.equal(readiness.state,'protected-review-eligible');
 assert.equal(readiness.totalTasks,300);
 assert.equal(readiness.readyForProtectedReview,true);
 assert.equal(readiness.canLaunch,false);
 const changed=await readOvernightPilotReadiness({batchId:'0800',
  ports:{...ports,verifyGrant:async()=>({...verified,firstAssignmentId:8001})}});
 assert.equal(changed.reason,'independent-grant-unavailable');
 assert.equal(changed.canLaunch,false);
});
