import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {makeMikeStandingMigrationPrivateReview,safeStandingReadFailure} from './trusted-runtime/mike-standing-migration-private-review.mjs';
import {makeStandingMikeMigrationAdmission,standingMigrationReview as pin} from './mike-standing-migration-admission.review.mjs';
// Public, already published signature fixture. Everything returned by the
// simulated transport below is test evidence, not current authorization.
const artifact={"manifest":"eyJraW5kIjoiYWxwaGEtdjItbWlrZS1vd25lci1wb2xpY3ktdjIiLCJhcHByb3ZhbElkIjoiZWVlZmQ0NjU2ZGE4M2MzZmJhNzg0NDY1ZDYwNGU0ZjU4NzQzZTk3YWQ1MTQxZTdiNWVkNTQ3MTZjZmFjZTNmYSIsIm93bmVySWQiOjIwODE4MjMyNSwicmVwb3NpdG9yeSI6IkFscGhhQWN0aXZpdGllcy9ha3NhcmJlbmxvY2tzbWl0aHMiLCJhc3NpZ25tZW50SWQiOiI4MDE5Iiwib3JpZ2luYWxNYW5pZmVzdCI6IjgyYzA0MjM3NDgzYzJlODk0NzgzMTBlMzUxN2UyY2ZjNGFiM2Q3YzdlNGJmMzhiNDZiNWQxYzgwMjI1MWM0M2MiLCJyZXZpZXdlZENvbW1pdCI6IjhiM2VkYzc3NDI2ZmQyMDFmMjQwYjZiZjgwOTdkMTgxN2MyN2I3ODMiLCJtaWdyYXRpb25EaWdlc3QiOiI2YjhiYTEzOTUzNTViMjAwYzUzN2UyNTAyNjQ1ZjAxMmZkZTAyNDdhNTVhNmZjMmMxN2JhYjJkMWQwNzNkMGQ0Iiwic2NvcGUiOiJtaWtlLXByaXZhdGUtc3RhZ2luZyIsInByb2R1Y3Rpb25BbGxvd2VkIjpmYWxzZSwiY3VzdG9tZXJEYXRhQWNjZXNzIjpmYWxzZSwiYWRkaXRpb25hbFNwZW5kQ2VudHMiOjAsImhpc3RvcmljYWxQcm92ZW5hbmNlVmVyaWZpZWQiOmZhbHNlLCJmcmVzaEJhc2VsaW5lQXBwcm92ZWQiOnRydWUsInByb3RlY3RlZEFwcHJvdmFsUnVuSWQiOjUxMDk3OTkzNzU4LCJpc3N1ZWRBdCI6MTc5Nzk1MzkzODM0MSwidmFsaWRVbnRpbFJldm9rZWQiOnRydWUsImV4ZWN1dGlvbkF1dGhvcml6ZWQiOmZhbHNlLCJjaGVja3MiOlt7IndvcmtmbG93SWQiOjQ1MDM3MzA5NiwiZXZlbnQiOiJwdWxsX3JlcXVlc3QiLCJydW5JZCI6NTA3MDkwNjk1MDV9LHsid29ya2Zsb3dJZCI6NDQzNzAxNDA2LCJldmVudCI6InB1bGxfcmVxdWVzdCIsInJ1bklkIjo1MDcwOTA2OTU0Nn0seyJ3b3JrZmxvd0lkIjo0NTY4NDQxMTgsImV2ZW50IjoicHVsbF9yZXF1ZXN0IiwicnVuSWQiOjUwNzA5MDY5NTAzfSx7IndvcmtmbG93SWQiOjQ1NjkzMjA1NywiZXZlbnQiOiJwdWxsX3JlcXVlc3QiLCJydW5JZCI6NTA3MDkwNjk1MzR9LHsid29ya2Zsb3dJZCI6NDU2ODUwMjA4LCJldmVudCI6InB1bGxfcmVxdWVzdCIsInJ1bklkIjo1MDcwOTA2OTYyMH0seyJ3b3JrZmxvd0lkIjo0NTY4NzgzNjUsImV2ZW50IjoicHVsbF9yZXF1ZXN0IiwicnVuSWQiOjUwNzA5MDY5NTQ3fSx7IndvcmtmbG93SWQiOjQ1OTgwMDQ5NiwiZXZlbnQiOiJwdWxsX3JlcXVlc3QiLCJydW5JZCI6NTA3MDkwNjk1Mjl9LHsid29ya2Zsb3dJZCI6NDU2OTc0MjMyLCJldmVudCI6InB1c2giLCJydW5JZCI6NTA3MDkwNjUwMTV9LHsid29ya2Zsb3dJZCI6NDU2ODQ0MTE4LCJldmVudCI6InB1c2giLCJydW5JZCI6NTA3MDkwNjUwMjl9XX0=","signature":"Bnkxtv+T5dur1NX0xNHwPQV56f7gztyoiV3Eo3yRXYtfaBUKomjiNe4LMnZhNudgOLHtUl61xbSz++mxun2RBA==","publicKeySpki":"MCowBQYDK2VwAyEAXVmmPdq2M4jvCSwxrlRSImH8oFbZKh8sgRoO7Fvp8XE="};
const owner=JSON.parse(Buffer.from(artifact.manifest,'base64'));
const signer='AlphaActivities/alpha-v2-independent-signer',engine='AlphaActivities/aksarbenlocksmiths';
const head='a'.repeat(40);
const names=new Map([[450373096,['compile']],[443701406,['verify']],[456844118,['recovery-contract','capacity-ledger']],[456932057,['integrated']],[456850208,['review']],[456878365,['concurrency']],[459800496,['integrated-launch-contract','direct-postgresql-resume']],[456974232,['ledger']]]);
const comment='APPROVE STANDING MIKE 8019 '+createHash('sha256').update(JSON.stringify({reviewedCommit:pin.reviewedCommit,migrationDigest:pin.migrationDigest,checks:owner.checks,protectedApprovalRunId:owner.protectedApprovalRunId})).digest('hex');
function fixture(mutate=(_url,v)=>v){
 const requests=[];
 const fetchAuthenticated=async(url,options)=>{
  requests.push(url);assert.equal(options.method,'GET');assert.equal(options.redirect,'error');assert.equal(options.cache,'no-store');assert.equal(options.headers['Cache-Control'],'no-store');
  const signing=url.includes(signer);
  let v;
  if(url.includes('/git/ref/'))v={ref:'refs/heads/main',object:{type:'commit',sha:head}};
  else if(url.includes('/contents/')){
   const [path,ref]=url.split('/contents/')[1].split('?ref=');
   assert.equal(ref,signing?head:pin.reviewedCommit);
   const bytes=signing?Buffer.from(JSON.stringify(path.endsWith('revocations.json')?{version:1,revokedIds:[]}:artifact)):readFileSync(new URL('./'+path.split('/').slice(2).join('/'),import.meta.url));
   v={path,type:'file',encoding:'base64',content:bytes.toString('base64')};
  }else{
   const id=Number(url.match(/\/runs\/(\d+)/)?.[1]);
   const c=owner.checks.find(x=>x.runId===id);
   if(url.endsWith('/approvals'))v=[{state:'approved',comment,user:{id:owner.ownerId},environments:[{name:'alpha-v2-signing'}]}];
   else if(url.includes('/jobs?')){
    const jobs=(signing?['preflight','sign','prepare-publication']:names.get(c.workflowId)).map(name=>({name,run_id:id,status:'completed',conclusion:'success',completed_at:new Date(owner.issuedAt-1000).toISOString()}));
    v={jobs,total_count:jobs.length};
   }else v={id,repository:{full_name:signing?signer:engine},workflow_id:signing?pin.signerWorkflowId:c.workflowId,event:signing?'workflow_dispatch':c.event,head_branch:'main',head_sha:pin.reviewedCommit,run_attempt:1,status:'completed',conclusion:'success',actor:{id:owner.ownerId},triggering_actor:{id:owner.ownerId}};
  }
  return {ok:true,json:async()=>mutate(url,structuredClone(v))};
 };
 return {run:makeStandingMikeMigrationAdmission({fetchAuthenticated}),requests,fetchAuthenticated};
}
test('published v2 signature and exact migration bytes yield only review admission',async()=>{
 const {run,requests}=fixture();const x=await run();
 assert.equal(x.bundleVerified,true);assert.equal(x.ownerAuthorized,true);
 assert.equal(x.machineVerificationPassed,true);assert.equal(x.validUntilRevoked,true);
 assert.equal(x.files.length,2);assert.equal(x.migrationDigest,pin.migrationDigest);
 assert.equal(x.migrationExecutionAuthorized,false);assert.equal(x.executionAuthorized,false);
 assert.equal(x.migrationApplied,false);assert.equal(x.historicalProvenanceVerified,false);
 assert.equal(x.independentHumanReview,false);assert(Object.isFrozen(x.files));assert(Object.isFrozen(x.files[0]));
 assert.equal(requests.filter(u=>u.includes('/git/ref/')).length,2);
});
test('reject caller override before any provider query',async()=>{const {run,requests}=fixture();await assert.rejects(()=>run({scope:'production'}),/caller scope/);assert.equal(requests.length,0);});
test('reject unauthenticated transport',()=>assert.throws(()=>makeStandingMikeMigrationAdmission({}),/authenticated/));
for(const [label,mutate,pattern] of [
 ['changed migration bytes',(u,v)=>u.includes('storage.review.sql')?{...v,content:Buffer.from('changed').toString('base64')}:v,/digest mismatch/],
 ['wrong migration path',(u,v)=>u.includes('bucket.review.sql')?{...v,path:'untrusted.sql'}:v,/Unexpected reviewed migration/],
 ['wrong protected workflow',(u,v)=>u.includes(signer)&&u.endsWith('/runs/'+owner.protectedApprovalRunId)?{...v,workflow_id:1}:v,/Protected owner approval/],
 ['revoked owner decision',(u,v)=>u.includes('revocations.json')?{...v,content:Buffer.from(JSON.stringify({version:1,revokedIds:[owner.approvalId]})).toString('base64')}:v,/revoked/],
 ['missing owner signature',(u,v)=>u.includes('mike-owner-policy-v2.signed.json')?{...v,content:Buffer.from('{}').toString('base64')}:v,/Missing signed owner policy/],
 ['one failed CI job',(u,v)=>u.includes(engine)&&u.includes('/jobs?')?{...v,jobs:v.jobs.map(j=>({...j,conclusion:'failure'}))}:v,/Required job/],
 ['wrong approval comment',(u,v)=>u.endsWith('/approvals')?v.map(x=>({...x,comment:'wrong'})):v,/Protected owner approval/]
])test('reject '+label,async()=>assert.rejects(fixture(mutate).run,pattern));
test('reject signer head drift during admission',async()=>{let i=0;await assert.rejects(fixture((u,v)=>u.includes('/git/ref/')&&++i===2?{...v,object:{type:'commit',sha:'b'.repeat(40)}}:v).run,/revision changed/);});
test('recheck current revocations on every invocation',async()=>{let revoke=false;const {run}=fixture((u,v)=>revoke&&u.includes('revocations.json')?{...v,content:Buffer.from(JSON.stringify({version:1,revokedIds:[owner.approvalId]})).toString('base64')}:v);assert.equal((await run()).ownerAuthorized,true);revoke=true;await assert.rejects(run,/revoked/);});

const fakeToken='synthetic-test-only-read-token-never-real';
test('dormant private reader checks all exact routes with existing read binding',async()=>{
 const f=fixture();const calls=[];
 const review=makeMikeStandingMigrationPrivateReview({env:{MIKE_EVIDENCE_GITHUB_READ_TOKEN:fakeToken},fetcher:async(url,options)=>{
  assert.equal(options.headers.Authorization,'Bearer '+fakeToken);assert.equal(options.headers['User-Agent'],'alpha-v2-trusted-runner-standing-review');assert.equal(options.redirect,'error');assert.equal(options.method,'GET');assert.equal(options.cache,'no-store');
  calls.push(url);
  const r=await f.fetchAuthenticated(url,options);
  return new Response(JSON.stringify(await r.json()),{status:200});
 }});
 const v=await review();assert.equal(v.bundleVerified,true);assert.equal(v.executionAuthorized,false);assert.equal(calls.length,27);
});
test('private review rejects caller inputs and missing dedicated credential',async()=>{
 assert.throws(()=>makeMikeStandingMigrationPrivateReview({env:{}}),/Dedicated authenticated/);
 let calls=0;const review=makeMikeStandingMigrationPrivateReview({env:{MIKE_EVIDENCE_GITHUB_READ_TOKEN:fakeToken},fetcher:async()=>{calls++;throw Error('unexpected');}});
 await assert.rejects(()=>review({assignmentId:'8020'}),/no request scope/);assert.equal(calls,0);
});
test('private reader rejects unauthorized response without leaking token',async()=>{
 const review=makeMikeStandingMigrationPrivateReview({env:{MIKE_EVIDENCE_GITHUB_READ_TOKEN:fakeToken},fetcher:async()=>new Response('forbidden',{status:403})});
 await assert.rejects(review,/review read rejected/);
});
test('private reader rejects oversized response',async()=>{
 const review=makeMikeStandingMigrationPrivateReview({env:{MIKE_EVIDENCE_GITHUB_READ_TOKEN:fakeToken},fetcher:async()=>new Response('x'.repeat(1_048_577),{status:200})});
 await assert.rejects(review,/response budget exceeded/);
});
test('private reader stops when an unapproved run ID appears in signer evidence',async()=>{
 // Protected signature prevents changes to a signed run reference; this input
 // tampers with current policy transport and cannot request another workflow.
 const f=fixture((u,v)=>u.includes('mike-owner-policy-v2.signed.json')?{...v,content:Buffer.from(JSON.stringify({...artifact,manifest:Buffer.from(JSON.stringify({...owner,protectedApprovalRunId:999999})).toString('base64')})).toString('base64')}:v);
 const calls=[];const review=makeMikeStandingMigrationPrivateReview({env:{MIKE_EVIDENCE_GITHUB_READ_TOKEN:fakeToken},fetcher:async(url,options)=>{calls.push(url);const r=await f.fetchAuthenticated(url,options);return new Response(JSON.stringify(await r.json()));}});
 await assert.rejects(review,/Invalid policy signature/);assert(!calls.some(u=>u.includes('/runs/999999')));
});


import {makeMikeStandingMigrationWorkflow,standingReviewProbeId} from './trusted-runtime/mike-standing-migration-workflow.review.mjs';
const diagnosticEnv={
 ALPHA_V2_MIKE_STANDING_REVIEW_ENABLED:'1',WORKERS_FREE_CONFIRMED:'1',
 ALPHA_V2_OVERNIGHT_V4_ENABLED:'0',ALPHA_V2_OVERNIGHT_SERVICE_VISUAL_ENABLED:'0',
 MIKE_EVIDENCE_GITHUB_READ_TOKEN:fakeToken
};
const diagnosticEvent={instanceId:standingReviewProbeId,payload:{probeId:standingReviewProbeId}};
function diagnostic({env=diagnosticEnv,mutate,attempt=1}={}){
 const f=fixture(mutate);const calls=[];const steps=[];
 class MockWorkflow{constructor(){this.env=env;}}
 const W=makeMikeStandingMigrationWorkflow({WorkflowEntrypoint:MockWorkflow,fetcher:async(url,options)=>{
  calls.push(url);assert.equal(options.headers.Authorization,'Bearer '+fakeToken);assert.equal(options.headers['User-Agent'],'alpha-v2-trusted-runner-standing-review');
  const r=await f.fetchAuthenticated(url,options);return new Response(JSON.stringify(await r.json()),{status:200});
 }});
 const step={do:async(name,config,fn)=>{steps.push({name,config});return fn({attempt});}};
 return {run:(event=diagnosticEvent)=>new W().run(event,step),calls,steps};
}
test('private workflow verifies exact bundle with no execution or migration permission',async()=>{
 const d=diagnostic();const r=await d.run();
 assert.equal(d.calls.length,27);assert.equal(d.steps.length,1);
 assert.equal(d.steps[0].config.retries.limit,0);assert.equal(r.approvalId,owner.approvalId);
 assert.equal(r.executionAuthorized,false);assert.equal(r.migrationApplied,false);
 assert.equal(r.migrationExecutionAuthorized,false);assert.equal(r.independentHumanReview,false);
 assert.equal(r.historicalProvenanceVerified,false);assert.equal(r.additionalSpendCents,0);
 assert.equal(r.validUntilRevoked,true);assert.equal(r.bundleVerified,true);
 assert(!JSON.stringify(r).includes(fakeToken));assert(!('files' in r));
});
for(const [key,values] of [
 ['ALPHA_V2_MIKE_STANDING_REVIEW_ENABLED',[undefined,'0',true]],
 ['WORKERS_FREE_CONFIRMED',[undefined,'0',true]],
 ['ALPHA_V2_OVERNIGHT_V4_ENABLED',[undefined,'1']],
 ['ALPHA_V2_OVERNIGHT_SERVICE_VISUAL_ENABLED',[undefined,'1']]
])test('private workflow denies unsafe '+key,async()=>{
 for(const value of values){
  const d=diagnostic({env:{...diagnosticEnv,[key]:value}});
  await assert.rejects(d.run(),/disabled/);assert.equal(d.calls.length,0);assert.equal(d.steps.length,0);
 }
});
test('private workflow rejects wrong instance or caller scope before opening provider',async()=>{
 for(const event of [
  {...diagnosticEvent,instanceId:'other'},
  {...diagnosticEvent,payload:{probeId:standingReviewProbeId,assignmentId:'8020'}},
  {...diagnosticEvent,payload:{probeId:standingReviewProbeId,scope:'production'}},
  {...diagnosticEvent,payload:standingReviewProbeId},
  {...diagnosticEvent,payload:null}
 ]){
  const d=diagnostic();await assert.rejects(d.run(event),/instance rejected/);
  assert.equal(d.calls.length,0);assert.equal(d.steps.length,0);
 }
});
test('private workflow refuses retry before any provider request',async()=>{
 const d=diagnostic({attempt:2});await assert.rejects(d.run(),/retry refused/);assert.equal(d.calls.length,0);
});
test('private workflow refuses missing dedicated read credential and sanitizes error',async()=>{
 const d=diagnostic({env:{...diagnosticEnv,MIKE_EVIDENCE_GITHUB_READ_TOKEN:undefined}});
 await assert.rejects(d.run(),/^Error: Private standing policy diagnostic failed closed: reader-config\/credential-unavailable$/);
 assert.equal(d.calls.length,0);
});
test('private workflow rechecks revocations and sanitizes provider errors',async()=>{
 const d=diagnostic({mutate:(url,v)=>url.includes('revocations.json')?{...v,content:Buffer.from(JSON.stringify({version:1,revokedIds:[owner.approvalId]})).toString('base64')}:v});
 await assert.rejects(d.run(),/^Error: Private standing policy diagnostic failed closed: admission\/verification-failed$/);
 assert(d.calls.length>0);assert.equal(d.steps.length,1);
});

test('bounded classified reader exposes only fixed stage/status and never provider contents',async()=>{
 for(const [status,code] of [[401,'unauthorized'],[403,'forbidden'],[404,'not-found'],[429,'rate-limited'],[500,'unexpected-status']]){
  const review=makeMikeStandingMigrationPrivateReview({env:{MIKE_EVIDENCE_GITHUB_READ_TOKEN:fakeToken},fetcher:async()=>new Response('secret-provider-body '+fakeToken,{status})});
  await assert.rejects(review,error=>safeStandingReadFailure(error)==='migration-bundle/'+code&&!String(error).includes(fakeToken)&&!String(error).includes('secret-provider-body'));
 }
});
test('classified reader hides fetch exception text and invalid JSON',async()=>{
 for(const [fetcher,code] of [
  [async()=>{throw Error('secret '+fakeToken);},'transport'],
  [async()=>new Response('secret '+fakeToken,{status:200}),'invalid-response']
 ]){
  const review=makeMikeStandingMigrationPrivateReview({env:{MIKE_EVIDENCE_GITHUB_READ_TOKEN:fakeToken},fetcher});
  await assert.rejects(review,error=>safeStandingReadFailure(error)==='migration-bundle/'+code&&!String(error).includes(fakeToken));
 }
 assert.equal(safeStandingReadFailure(Object.assign(Error(fakeToken),{stage:'signer-head',code:'forbidden'})),'admission/verification-failed');
});
test('classified reader identifies restricted signer repository read without exposing URL',async()=>{
 const f=fixture();const review=makeMikeStandingMigrationPrivateReview({env:{MIKE_EVIDENCE_GITHUB_READ_TOKEN:fakeToken},fetcher:async(url,options)=>{
  if(url.includes('/git/ref/'))return new Response('not available',{status:404});
  const r=await f.fetchAuthenticated(url,options);return new Response(JSON.stringify(await r.json()));
 }});
 await assert.rejects(review,error=>safeStandingReadFailure(error)==='signer-head/not-found'&&!String(error).includes('github.com'));
});
test('classified workflow never reuses the failed original diagnostic instance',async()=>{
 const d=diagnostic();
 for(const old of ['mike-8019-standing-review-v2-51097993758','mike-8019-standing-review-v2-51097993758-classified']){await assert.rejects(d.run({instanceId:old,payload:{probeId:old}}),/instance rejected/);}
 assert.equal(d.calls.length,0);assert.equal(d.steps.length,0);
});
test('classified workflow persists only allowlisted stage/code for provider denial',async()=>{
 class MockWorkflow{constructor(){this.env=diagnosticEnv;}}
 const W=makeMikeStandingMigrationWorkflow({WorkflowEntrypoint:MockWorkflow,fetcher:async()=>new Response('sensitive provider detail '+fakeToken,{status:403})});
 await assert.rejects(new W().run(diagnosticEvent,{do:async(_name,_config,fn)=>fn({attempt:1})}),error=>String(error)==='Error: Private standing policy diagnostic failed closed: migration-bundle/forbidden'&&!String(error).includes(fakeToken));
});

test('primary rate limit distinguished from other 403 responses using fixed status only',async()=>{
 for(const [header,code] of [['0','rate-limited'],['1','forbidden'],['invalid','forbidden']]){
  const review=makeMikeStandingMigrationPrivateReview({env:{MIKE_EVIDENCE_GITHUB_READ_TOKEN:fakeToken},fetcher:async()=>new Response('secret-provider-body '+fakeToken,{status:403,headers:{'X-RateLimit-Remaining':header}})});
  await assert.rejects(review,error=>safeStandingReadFailure(error)==='migration-bundle/'+code&&!String(error).includes(fakeToken)&&!String(error).includes('secret-provider-body'));
 }
});
