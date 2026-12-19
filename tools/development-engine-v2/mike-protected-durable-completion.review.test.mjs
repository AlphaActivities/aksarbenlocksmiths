import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {composeProtectedMikeDurableCompletion} from './mike-protected-durable-completion.review.mjs';
const published={"manifest":"eyJraW5kIjoiYWxwaGEtdjItbWlrZS1zdGFnaW5nLWV2aWRlbmNlLXYxIiwiY2xpZW50IjoibWlrZSIsInJlcG9zaXRvcnkiOiJBbHBoYUFjdGl2aXRpZXMvYWtzYXJiZW5sb2Nrc21pdGhzIiwiYnJhbmNoIjoicHJldmlldy9jbG91ZGZsYXJlIiwicHJvZHVjdGlvbkFsbG93ZWQiOmZhbHNlLCJjdXN0b21lckRhdGFBY2Nlc3MiOmZhbHNlLCJhZGRpdGlvbmFsU3BlbmRDZW50cyI6MCwicGxhbnMiOlt7ImFzc2lnbm1lbnRJZCI6IjgwMTkiLCJiZWZvcmUiOnsiY29tbWl0IjoiNTg4MTg1NmUzM2I1M2U4NDljMzZkMGJhMWI5YzU5OGVkNDlmNDM4OCIsInZlcnNpb24iOiIyOTllOTg5Yy03MTAxLTRjYzEtODIxYS00ODljMWQwZjk5NTQifSwiY2FuZGlkYXRlU2hhIjoiZDM5YTI0MDA5ZDQyMGYwMGUxZDliYzZiMDcxNWY0YTMyNmEzMjA2OSIsImJyb3dzZXJSdW5JZCI6NDg4MjQzMDIxOTB9LHsiYXNzaWdubWVudElkIjoiODAyMCIsImJlZm9yZSI6eyJjb21taXQiOiJkMzlhMjQwMDlkNDIwZjAwZTFkOWJjNmIwNzE1ZjRhMzI2YTMyMDY5IiwicHJlZGVjZXNzb3JBc3NpZ25tZW50SWQiOiI4MDE5In0sImNhbmRpZGF0ZVNoYSI6IjI0MTU2NGY5OTBjZmFmMjJlM2ZjNjE4ODMwODk1YWE3NjExNGRjNDYiLCJicm93c2VyUnVuSWQiOjQ4ODI0MzAyMTkwfV0sImdyYW50SWQiOiJiMGFiYmRkYS03MDExLTQyYzUtOTZhZi0wYzY5NTAwNGYzM2MiLCJ2YWxpZEZyb20iOjE3OTcwNjg3MzYxNTgsImV4cGlyZXNBdCI6MTc5NzE1NTEzNjE1OH0=","signature":"f//0ce4gxgnSc2atj9PxR4xdTqqahchUMN9z9+PmAYOMLM7/9dsh6XUXRnjYrl6QloUtZLFm6Vg0ngp4p2sBBg==","publicKeySpki":"MCowBQYDK2VwAyEAXVmmPdq2M4jvCSwxrlRSImH8oFbZKh8sgRoO7Fvp8XE="};
const originalManifest='82c04237483c2e89478310e3517e2cfc4ab3d7c7e4bf38b46b5d1c802251c43c';
const grantDigest=createHash('sha256').update(Buffer.from(published.manifest,'base64')).digest('hex');
const input={assignmentId:'8019',grantDigest,originalManifest,
  originalInstance:'alpha-v2-8019-'+originalManifest,
  instanceId:'alpha-v2-recovery-8019-'+grantDigest,
  lease:'12345678-1234-1234-1234-123456789abc'};
function fixture(){
 const calls={signer:0,storage:0,database:0,finish:0,persist:0};
 const env={ALPHA_V2_MIKE_EVIDENCE_ENABLED:'1',
  MIKE_EVIDENCE_REGISTRAR_DB:{connectionString:'registrar'},
  MIKE_EVIDENCE_FINISHER_DB:{connectionString:'finisher'}};
 const deps={
  postgres:()=>{calls.database++;throw Error('should not touch SQL with expired signing')},
  fetchGitHubAuthenticated:async url=>{
   calls.signer++;
   let result=null;
   if(url.endsWith('/git/ref/heads/main'))result={ref:'refs/heads/main',object:{type:'commit',sha:'d'.repeat(40)}};
   if(url.includes('mike-staging-evidence-v1.signed.json?ref='))result={path:'policies/mike-staging-evidence-v1.signed.json',type:'file',encoding:'base64',content:Buffer.from(JSON.stringify(published)).toString('base64')};
   if(url.includes('revocations.json?ref='))result={path:'policies/revocations.json',type:'file',encoding:'base64',content:Buffer.from(JSON.stringify({version:1,revokedIds:[]})).toString('base64')};
   if(!result)throw Error('Unexpected GitHub read');
   return {ok:true,json:async()=>result};
  },
  estimate:async()=>{throw Error('should not estimate with expired grant')},
  authenticateCapture:async()=>{throw Error('should not authenticate screenshots with expired grant')},
  decodePng:async()=>{throw Error('should not decode screenshots with expired grant')},
  storage:{get:async()=>{calls.storage++;throw Error('should not fetch screenshot')}},
  fetchStorageAuthenticated:async()=>{calls.persist++;throw Error('should not call private storage without signed grant')},
  putReceiptIfAbsent:async()=>{calls.persist++;throw Error('should not write receipt')},
  readReceipt:async()=>{calls.persist++;throw Error('should not read receipt')},
  // Injection attempts, these must never override restricted DB implementations.
  finish:async()=>{calls.finish++;return {status:'verified'}},
  verifyCompletion:async()=>({status:'verified'}),
  verifyAuthorization:async()=>({verified:true}),
  resolveVerifiedPlan:async()=>({status:'verified'})
 };
 return {env,deps,calls};
}
test('expired protected signer disallows screenshot reads and any completion write',async()=>{
 const f=fixture();
 const finish=composeProtectedMikeDurableCompletion(f.env,f.deps);
 await assert.rejects(finish(input),/Grant expired or invalid/);
 assert.equal(f.calls.signer,3);
 assert.deepEqual([f.calls.storage,f.calls.database,f.calls.finish,f.calls.persist],[0,0,0,0]);
});
test('fails with revocation even when grant valid at original issuance',async()=>{
 const f=fixture();
 const manifest=JSON.parse(Buffer.from(published.manifest,'base64').toString());
 f.deps.now=()=>manifest.validFrom+5000;
 f.deps.fetchGitHubAuthenticated=async url=>{
  f.calls.signer++;
  if(url.endsWith('main'))return {ok:true,json:async()=>({ref:'refs/heads/main',object:{type:'commit',sha:'d'.repeat(40)}})};
  const isRev=url.includes('revocations.json');
  const value=isRev?{version:1,revokedIds:[manifest.grantId]}:published;
  const path=isRev?'policies/revocations.json':'policies/mike-staging-evidence-v1.signed.json';
  return {ok:true,json:async()=>({path,type:'file',encoding:'base64',content:Buffer.from(JSON.stringify(value)).toString('base64')})};
 };
 await assert.rejects(composeProtectedMikeDurableCompletion(f.env,f.deps)(input),/revoked/);
 assert.equal(f.calls.database,0);assert.equal(f.calls.persist,0);
});
test('execution disabled rejects private completion before any dependency access',()=>{
 const f=fixture();f.env.ALPHA_V2_MIKE_EVIDENCE_ENABLED='0';
 assert.throws(()=>composeProtectedMikeDurableCompletion(f.env,f.deps),/disabled/);
 assert.equal(f.calls.signer,0);
});
test('unverified customer controlled completion ports are never sufficient',()=>{
 const f=fixture();
 delete f.deps.fetchGitHubAuthenticated;
 assert.throws(()=>composeProtectedMikeDurableCompletion(f.env,f.deps),/Missing verified private completion port/);
});
test('private screenshot read capability is mandatory',()=>{
 const f=fixture();
 delete f.deps.storage;
 assert.throws(()=>composeProtectedMikeDurableCompletion(f.env,f.deps),/Missing private screenshot storage/);
});

test('private PNG decoder is bound to reviewed code, not caller supplied callback',()=>{
 const f=fixture();delete f.deps.decodePng;
 assert.doesNotThrow(()=>composeProtectedMikeDurableCompletion(f.env,f.deps));
 f.deps.decodePng=async()=>({decoded:true,complete:true,width:390,height:2});
 assert.doesNotThrow(()=>composeProtectedMikeDurableCompletion(f.env,f.deps));
});
test('untrusted caller receipt methods cannot replace protected Supabase ports',()=>{
 const f=fixture();delete f.deps.putReceiptIfAbsent;delete f.deps.readReceipt;
 assert.doesNotThrow(()=>composeProtectedMikeDurableCompletion(f.env,f.deps));
 delete f.deps.fetchStorageAuthenticated;
 assert.throws(()=>composeProtectedMikeDurableCompletion(f.env,f.deps),/Missing verified private completion port fetchStorageAuthenticated/);
});
