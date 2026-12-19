import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {composeProtectedMikeRecovery} from './mike-protected-recovery-compose.review.mjs';
const signed={"manifest":"eyJraW5kIjoiYWxwaGEtdjItbWlrZS1zdGFnaW5nLWV2aWRlbmNlLXYxIiwiY2xpZW50IjoibWlrZSIsInJlcG9zaXRvcnkiOiJBbHBoYUFjdGl2aXRpZXMvYWtzYXJiZW5sb2Nrc21pdGhzIiwiYnJhbmNoIjoicHJldmlldy9jbG91ZGZsYXJlIiwicHJvZHVjdGlvbkFsbG93ZWQiOmZhbHNlLCJjdXN0b21lckRhdGFBY2Nlc3MiOmZhbHNlLCJhZGRpdGlvbmFsU3BlbmRDZW50cyI6MCwicGxhbnMiOlt7ImFzc2lnbm1lbnRJZCI6IjgwMTkiLCJiZWZvcmUiOnsiY29tbWl0IjoiNTg4MTg1NmUzM2I1M2U4NDljMzZkMGJhMWI5YzU5OGVkNDlmNDM4OCIsInZlcnNpb24iOiIyOTllOTg5Yy03MTAxLTRjYzEtODIxYS00ODljMWQwZjk5NTQifSwiY2FuZGlkYXRlU2hhIjoiZDM5YTI0MDA5ZDQyMGYwMGUxZDliYzZiMDcxNWY0YTMyNmEzMjA2OSIsImJyb3dzZXJSdW5JZCI6NDg4MjQzMDIxOTB9LHsiYXNzaWdubWVudElkIjoiODAyMCIsImJlZm9yZSI6eyJjb21taXQiOiJkMzlhMjQwMDlkNDIwZjAwZTFkOWJjNmIwNzE1ZjRhMzI2YTMyMDY5IiwicHJlZGVjZXNzb3JBc3NpZ25tZW50SWQiOiI4MDE5In0sImNhbmRpZGF0ZVNoYSI6IjI0MTU2NGY5OTBjZmFmMjJlM2ZjNjE4ODMwODk1YWE3NjExNGRjNDYiLCJicm93c2VyUnVuSWQiOjQ4ODI0MzAyMTkwfV0sImdyYW50SWQiOiJiMGFiYmRkYS03MDExLTQyYzUtOTZhZi0wYzY5NTAwNGYzM2MiLCJ2YWxpZEZyb20iOjE3OTcwNjg3MzYxNTgsImV4cGlyZXNBdCI6MTc5NzE1NTEzNjE1OH0=","signature":"f//0ce4gxgnSc2atj9PxR4xdTqqahchUMN9z9+PmAYOMLM7/9dsh6XUXRnjYrl6QloUtZLFm6Vg0ngp4p2sBBg==","publicKeySpki":"MCowBQYDK2VwAyEAXVmmPdq2M4jvCSwxrlRSImH8oFbZKh8sgRoO7Fvp8XE="};
const signerRevision='d'.repeat(40);
const originalManifest='82c04237483c2e89478310e3517e2cfc4ab3d7c7e4bf38b46b5d1c802251c43c';
const input={
 assignmentId:'8019',originalManifest,originalInstance:'alpha-v2-8019-'+originalManifest,
 grantDigest:createHash('sha256').update(Buffer.from(signed.manifest,'base64')).digest('hex')
};
function fixture(){
 const calls={github:0,postgres:0,cloudflare:0,telemetry:0,checkpoint:0};
 const env={ALPHA_V2_MIKE_EVIDENCE_ENABLED:'1',
   MIKE_EVIDENCE_REGISTRAR_DB:{connectionString:'registrar'},
   MIKE_EVIDENCE_FINISHER_DB:{connectionString:'finisher'}};
 const telemetrySql=async()=>{calls.telemetry++;throw Error('unexpected capacity mutation');};
 telemetrySql.begin=async()=>{calls.telemetry++;throw Error('unexpected telemetry mutation');};
 const deps={
   postgres:()=>{calls.postgres++;throw Error('no unauthorized DB read')},
   fetchAuthenticated:async()=>{calls.cloudflare++;throw Error('no workflow launch')},
   fetchGitHubAuthenticated:async url=>{
     calls.github++;
     let result;
     if(url.endsWith('/git/ref/heads/main'))result={ref:'refs/heads/main',object:{sha:signerRevision,type:'commit'}};
     else if(url.includes('/contents/policies/mike-staging-evidence-v1.signed.json?ref=')){
       result={type:'file',path:'policies/mike-staging-evidence-v1.signed.json',encoding:'base64',
         content:Buffer.from(JSON.stringify(signed)).toString('base64')};
     } else if(url.includes('/contents/policies/revocations.json?ref=')){
       result={type:'file',path:'policies/revocations.json',encoding:'base64',
         content:Buffer.from(JSON.stringify({version:1,revokedIds:[]})).toString('base64')};
     } else throw Error('unexpected GitHub read '+url);
     return {ok:true,json:async()=>result};
   },
   readAuthenticatedCheckpoint:async()=>{calls.checkpoint++;throw Error('no authenticated checkpoint without signer grant')},
   authenticateCheckpoint:async()=>{calls.checkpoint++;throw Error('no metadata attestation without signer grant')},
   storage:{get:async()=>{calls.checkpoint++;throw Error('no screenshot bytes without signer grant')}},
   accountId:'c'.repeat(32),readProvider:async()=>{throw Error('no capacity call')},
   capacitySql:async()=>{throw Error('no reservation')},telemetrySql,
   estimate:async()=>{throw Error('no estimate for expired grant')},
   // Explicit forged methods cannot override the trusted internal resolver.
   verifyAuthorization:async()=>true,
   resolveVerifiedPlan:async()=>({assignmentId:'8019',...input,estimate:{}})
 };
 return {env,deps,calls};
}
test('expired but correctly signed grant rejects before original DB or Cloudflare create',async()=>{
 const f=fixture(),run=composeProtectedMikeRecovery(f.env,f.deps);
 await assert.rejects(run(input),/Grant expired or invalid/);
 assert.equal(f.calls.github,3);
 assert.equal(f.calls.postgres,0);
 assert.equal(f.calls.cloudflare,0);
 assert.equal(f.calls.telemetry,0);
 assert.equal(f.calls.checkpoint,0);
});
test('execution disabled refuses even construction of a recovery runner',()=>{
 const f=fixture();f.env.ALPHA_V2_MIKE_EVIDENCE_ENABLED='0';
 assert.throws(()=>composeProtectedMikeRecovery(f.env,f.deps),/Mike execution disabled/);
 assert.equal(f.calls.github,0);
});
test('missing trusted GitHub reader cannot fall back to user supplied authorization',()=>{
 const f=fixture();delete f.deps.fetchGitHubAuthenticated;
 assert.throws(()=>composeProtectedMikeRecovery(f.env,f.deps),/Protected recovery capabilities missing/);
});

test('missing independent existing 390 evidence provenance prevents recovery construction',()=>{
 const f=fixture();delete f.deps.readAuthenticatedCheckpoint;
 assert.throws(()=>composeProtectedMikeRecovery(f.env,f.deps),
  /Independent original 8019 checkpoint capabilities required/);
});
test('original evidence gate cannot be bypassed by forged caller approval',()=>{
 const f=fixture();delete f.deps.authenticateCheckpoint;
 f.deps.verifyAuthorization=async()=>({approved:true});
 f.deps.resolveVerifiedPlan=async()=>({assignmentId:'8019',grantDigest:input.grantDigest});
 assert.throws(()=>composeProtectedMikeRecovery(f.env,f.deps),
  /Independent original 8019 checkpoint capabilities required/);
});
