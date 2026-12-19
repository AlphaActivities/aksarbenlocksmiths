import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {makeProtectedMikePlanPorts} from './mike-protected-plan-ports.review.mjs';
const published={"manifest":"eyJraW5kIjoiYWxwaGEtdjItbWlrZS1zdGFnaW5nLWV2aWRlbmNlLXYxIiwiY2xpZW50IjoibWlrZSIsInJlcG9zaXRvcnkiOiJBbHBoYUFjdGl2aXRpZXMvYWtzYXJiZW5sb2Nrc21pdGhzIiwiYnJhbmNoIjoicHJldmlldy9jbG91ZGZsYXJlIiwicHJvZHVjdGlvbkFsbG93ZWQiOmZhbHNlLCJjdXN0b21lckRhdGFBY2Nlc3MiOmZhbHNlLCJhZGRpdGlvbmFsU3BlbmRDZW50cyI6MCwicGxhbnMiOlt7ImFzc2lnbm1lbnRJZCI6IjgwMTkiLCJiZWZvcmUiOnsiY29tbWl0IjoiNTg4MTg1NmUzM2I1M2U4NDljMzZkMGJhMWI5YzU5OGVkNDlmNDM4OCIsInZlcnNpb24iOiIyOTllOTg5Yy03MTAxLTRjYzEtODIxYS00ODljMWQwZjk5NTQifSwiY2FuZGlkYXRlU2hhIjoiZDM5YTI0MDA5ZDQyMGYwMGUxZDliYzZiMDcxNWY0YTMyNmEzMjA2OSIsImJyb3dzZXJSdW5JZCI6NDg4MjQzMDIxOTB9LHsiYXNzaWdubWVudElkIjoiODAyMCIsImJlZm9yZSI6eyJjb21taXQiOiJkMzlhMjQwMDlkNDIwZjAwZTFkOWJjNmIwNzE1ZjRhMzI2YTMyMDY5IiwicHJlZGVjZXNzb3JBc3NpZ25tZW50SWQiOiI4MDE5In0sImNhbmRpZGF0ZVNoYSI6IjI0MTU2NGY5OTBjZmFmMjJlM2ZjNjE4ODMwODk1YWE3NjExNGRjNDYiLCJicm93c2VyUnVuSWQiOjQ4ODI0MzAyMTkwfV0sImdyYW50SWQiOiJiMGFiYmRkYS03MDExLTQyYzUtOTZhZi0wYzY5NTAwNGYzM2MiLCJ2YWxpZEZyb20iOjE3OTcwNjg3MzYxNTgsImV4cGlyZXNBdCI6MTc5NzE1NTEzNjE1OH0=","signature":"f//0ce4gxgnSc2atj9PxR4xdTqqahchUMN9z9+PmAYOMLM7/9dsh6XUXRnjYrl6QloUtZLFm6Vg0ngp4p2sBBg==","publicKeySpki":"MCowBQYDK2VwAyEAXVmmPdq2M4jvCSwxrlRSImH8oFbZKh8sgRoO7Fvp8XE="};
const manifest=JSON.parse(Buffer.from(published.manifest,'base64'));
const originalManifest='82c04237483c2e89478310e3517e2cfc4ab3d7c7e4bf38b46b5d1c802251c43c';
const request={assignmentId:'8019',originalManifest,originalInstance:'alpha-v2-8019-'+originalManifest,
 grantDigest:createHash('sha256').update(Buffer.from(published.manifest,'base64')).digest('hex')};
const original={assignment_id:'8019',instance_id:request.originalInstance,
  manifest_digest:originalManifest,signer_commit:'e944d70f9fdf835989c062e1c8df6a97dc15fe15'};
const estimate={databaseBytes:1000,storageBytes:1000,requests:10,workflowSteps:2,browserMs:1000};
function fixture(overrides={}){
 let calls={head:0,published:0,revocations:0,original:0,estimate:0},heads=[...''];
 const deps={
  now:()=>manifest.validFrom+1000,
  readSignerHead:async()=>{calls.head++;return 'd'.repeat(40)},
  readPublishedAt:async head=>{assert.equal(head,'d'.repeat(40));calls.published++;return published},
  readRevocationsAt:async head=>{assert.equal(head,'d'.repeat(40));calls.revocations++;return {version:1,revokedIds:[]}},
  readOriginal:async assignment=>{assert.equal(assignment,'8019');calls.original++;return original},
  estimate:async()=>{calls.estimate++;return {...estimate}},
  ...overrides
 };
 return {ports:makeProtectedMikePlanPorts(deps),calls,deps};
}
test('valid signed historical publication resolves exact registered original and deterministic budget',async()=>{
 const {ports,calls}=fixture();
 const plan=await ports.resolveVerifiedPlan(request);
 assert.equal(plan.grantDigest,request.grantDigest);
 assert.equal(plan.originalInstance,original.instance_id);
 assert.equal(plan.originalManifest,original.manifest_digest);
 assert.equal(plan.grantId,manifest.grantId);
 assert.deepEqual(plan.estimate,estimate);
 assert.ok(Object.isFrozen(plan)&&Object.isFrozen(plan.estimate));
 assert.equal(calls.head,2);assert.equal(calls.original,1);
});
test('expired signed grant can never be used at present',async()=>{
 const {ports}=fixture({now:Date.now});
 await assert.rejects(ports.resolveVerifiedPlan(request),/Grant expired or invalid/);
});
test('wrong request digest is rejected even when signature itself verifies',async()=>{
 const {ports}=fixture();
 await assert.rejects(ports.resolveVerifiedPlan({...request,grantDigest:'f'.repeat(64)}),
 /Protected grant does not match recovery request/);
});
test('missing or revoked protected ledger fails closed before reading original',async()=>{
 const {ports}=fixture({readRevocationsAt:async()=>({version:1,revokedIds:[manifest.grantId]})});
 await assert.rejects(ports.resolveVerifiedPlan(request),/revoked/);
 const f=fixture({readRevocationsAt:async()=>null});
 await assert.rejects(f.ports.resolveVerifiedPlan(request),/revocations unavailable/);
 assert.equal(f.calls.original,0);
});
test('reject signer revision change during exact signed publication reads',async()=>{
 let i=0;const {ports}=fixture({readSignerHead:async()=>++i===1?'d'.repeat(40):'e'.repeat(40)});
 await assert.rejects(ports.resolveVerifiedPlan(request),/signer revision changed/);
});
test('reject missing or substituted original registration',async()=>{
 const {ports}=fixture({readOriginal:async()=>({...original,signer_commit:'e'.repeat(40)})});
 await assert.rejects(ports.resolveVerifiedPlan(request),/Original 8019 registration mismatch/);
});
test('reject user supplied original instance from another registered execution',async()=>{
 const {ports,calls}=fixture();
 await assert.rejects(ports.resolveVerifiedPlan({...request,originalInstance:'invalid'}),/Invalid Mike recovery request/);
 assert.equal(calls.head,0);
});
test('reject untrusted or oversized resource estimates',async()=>{
 const a=fixture({estimate:async()=>({...estimate,requests:1000000})});
 await assert.rejects(a.ports.resolveVerifiedPlan(request),/Invalid trusted resource estimate/);
 const b=fixture({estimate:async()=>({...estimate,extra:1})});
 await assert.rejects(b.ports.resolveVerifiedPlan(request),/Invalid trusted resource estimate/);
});
test('authorization repeatedly rechecks latest protected grant and original ledger',async()=>{
 const {ports,calls}=fixture();
 const prior=await ports.resolveVerifiedPlan(request);
 await ports.verifyAuthorization(request,prior);
 await ports.verifyAuthorization(request,prior);
 assert.equal(calls.published,3);assert.equal(calls.revocations,3);assert.equal(calls.original,3);
});
test('rechecks reject changing trusted estimate during a run',async()=>{
 let n=0;
 const {ports}=fixture({estimate:async()=>({...estimate,requests:++n===1?10:20})});
 const prior=await ports.resolveVerifiedPlan(request);
 await assert.rejects(ports.verifyAuthorization(request,prior),/Authorization or estimate changed/);
});
test('connector failures cannot silently authorize a launch',async()=>{
 const {ports}=fixture({readSignerHead:async()=>{throw Error('provider unavailable')}});
 await assert.rejects(ports.resolveVerifiedPlan(request),/provider unavailable/);
});
