// REVIEW-ONLY composition. No network, credential minting, environment reads, or provider effect.
// Reuse PR48 makeVerifier({policy,jwks,sourceUri}); trusted adapter supplies verifier.
// The eventual provider host must replace fixture ports only after separate reviewed authorization.
import {createHash} from 'node:crypto';
const hash=x=>createHash('sha256').update(x).digest('hex');
const hex=(v,n=64)=>typeof v==='string'&&v.length===n&&/^[a-f0-9]+$/.test(v);
const id=v=>typeof v==='string'&&/^[1-9][0-9]{0,29}$/.test(v);
const keys=(o,a)=>o&&Object.getPrototypeOf(o)===Object.prototype&&Reflect.ownKeys(o).length===a.length&&a.every(k=>Object.hasOwn(Object.getOwnPropertyDescriptor(o,k)??{},'value'));
const need=x=>{if(!x)throw Error('identity broker held')};
const gate=(state)=>Object.freeze({state,reviewOnly:true,executionAuthorized:false,activationAuthorized:false,retry:false,hold:true});
const allowedKinds=new Set(['asset.identity','asset.read','storage.write','storage.readback']);
const policyFields=['mode','repository','repositoryId','ownerId','actorId','workflowId','workflowPath','workflowRef','workflowSha','sourceSha','ref','environment','environmentId','environmentNodeId','visibility','subject','jobName','runId','checkRunId','jobId','runNonce','grantDigest','manifestDigest','releaseDigest','approvalDigest','dispatchDigest','operations'];
const issuer='https://token.actions.githubusercontent.com';
const activeEnv='alpha-v2-mike-private-capture';
export function operationAudience(runNonce,operationDigest){
 need(hex(runNonce)&&hex(operationDigest));
 return 'urn:alpha-v2:mike:8019:'+runNonce+':'+operationDigest;
}
function freezePolicy(p){
 need(keys(p,policyFields)&&p.mode==='disposable-fixture-only');
 need(p.repository==='AlphaActivities/alpha-v2-mike-protected-runner'&&p.ownerId==='208182325'&&p.actorId==='208182325'&&!['1031468590','1485133741'].includes(p.repositoryId));
 need(p.environment===activeEnv&&p.visibility==='public'&&p.ref==='refs/heads/main');
 need(p.workflowPath==='.github/workflows/mike-github-private-capture.yml'&&p.workflowRef===p.repository+'/'+p.workflowPath+'@'+p.ref);
 need([p.repositoryId,p.ownerId,p.actorId,p.workflowId,p.environmentId,p.runId,p.checkRunId,p.jobId].every(id));
 need(hex(p.workflowSha,40)&&hex(p.sourceSha,40)&&p.workflowSha===p.sourceSha);
 need([p.runNonce,p.grantDigest,p.manifestDigest,p.releaseDigest,p.approvalDigest,p.dispatchDigest].every(x=>hex(x)));
 need(typeof p.environmentNodeId==='string'&&p.environmentNodeId.length>=1&&p.environmentNodeId.length<=128&&typeof p.subject==='string'&&p.subject.length>=1&&p.subject.length<=512&&typeof p.jobName==='string'&&p.jobName.length>0&&p.jobName.length<=128);
 need(Array.isArray(p.operations)&&p.operations.length>=1&&p.operations.length<=256);
 const ops=p.operations.map(op=>{
  need(keys(op,['digest','kind','descriptorDigest'])&&hex(op.digest)&&hex(op.descriptorDigest)&&allowedKinds.has(op.kind));
  return Object.freeze({...op});
 });
 need(new Set(ops.map(op=>op.digest)).size===ops.length);
 return Object.freeze({...p,operations:Object.freeze(ops)});
}
function claimPolicy(p,op){
 return Object.freeze({iss:issuer,aud:operationAudience(p.runNonce,op.digest),sub:p.subject,
 repository:p.repository,repository_id:p.repositoryId,repository_owner_id:p.ownerId,repository_visibility:p.visibility,
 ref:p.ref,sha:p.sourceSha,workflow_ref:p.workflowRef,workflow_sha:p.workflowSha,environment:p.environment,
 environment_node_id:p.environmentNodeId,actor_id:p.actorId,ref_protected:'true',event_name:'workflow_dispatch',
 runner_environment:'github-hosted',run_id:p.runId,run_attempt:'1',check_run_id:p.checkRunId});
}
function binding(p,op){
 // Stable order; only server-pinned fields. No caller-supplied config.
 return Object.freeze({assignment:'8019',engine:'github-chromium',repositoryId:p.repositoryId,ownerId:p.ownerId,
 actorId:p.actorId,workflowId:p.workflowId,workflowPath:p.workflowPath,workflowSha:p.workflowSha,sourceSha:p.sourceSha,
 environmentId:p.environmentId,environmentNodeId:p.environmentNodeId,runId:p.runId,runAttempt:'1',jobId:p.jobId,
 checkRunId:p.checkRunId,runNonce:p.runNonce,grantDigest:p.grantDigest,manifestDigest:p.manifestDigest,releaseDigest:p.releaseDigest,
 approvalDigest:p.approvalDigest,dispatchDigest:p.dispatchDigest,operationDigest:op.digest,operationKind:op.kind,descriptorDigest:op.descriptorDigest});
}
function authorityMatches(s,b,t){
 need(s?.verifiedSignature===true&&s?.independentReviewVerified===true&&s?.ownerApprovalVerified===true&&s?.dispatchBindingVerified===true&&s?.executionAuthorized===true);
 need(s.bindingDigest===hash(JSON.stringify(b))&&s.assignment==='8019'&&s.engine==='github-chromium'&&s.revoked===false&&s.additionalSpendCents===0&&s.productionAllowed===false&&s.customerDataAccess===false);
 need(Number.isSafeInteger(s.observedAt)&&s.observedAt<=t&&t-s.observedAt<=60&&Number.isSafeInteger(s.expiresAt)&&s.expiresAt>t);
}
function githubMatches(g,p,t){
 // Adapter must independently fetch provider facts and approval records. No caller fields.
 need(g?.repository===p.repository&&g.repositoryId===p.repositoryId&&g.ownerId===p.ownerId&&g.visibility===p.visibility&&g.workflowId===p.workflowId&&g.workflowPath===p.workflowPath&&g.workflowSha===p.workflowSha&&g.headSha===p.sourceSha);
 need(g.ref===p.ref&&g.refType==='branch'&&g.refProtected===true&&g.event==='workflow_dispatch'&&g.actorId===p.actorId&&g.triggeringActorId===p.actorId&&g.runId===p.runId&&g.runAttempt==='1'&&g.runStatus==='in_progress');
 need(g.jobId===p.jobId&&g.jobName===p.jobName&&g.jobStatus==='in_progress'&&g.jobRunId===p.runId&&g.jobHeadSha===p.sourceSha&&g.runnerHosted===true);
 // check_run_url from API, not workflow job database id. Compare parsed URL to independently read check run.
 need(g.checkRunUrl==='https://api.github.com/repos/'+p.repository+'/check-runs/'+p.checkRunId&&g.checkRunId===p.checkRunId&&g.checkRunHeadSha===p.sourceSha&&g.checkRunRunBindingVerified===true);
 need(g.environment===p.environment&&g.environmentId===p.environmentId&&g.environmentNodeId===p.environmentNodeId&&g.environmentSelectedRef===p.ref&&g.ownerReviewRequired===true&&g.adminBypassAllowed===false&&g.approvalDigest===p.approvalDigest&&g.approvalVerified===true);
 need(g.dispatchDigest===p.dispatchDigest&&Number.isSafeInteger(g.observedAt)&&g.observedAt<=t&&t-g.observedAt<=60);
}
export function makeProtectedOperationBrokerReview({policy,verifierFactory,readVerifiedAuthority,readVerifiedGitHub,claimAndObserveLease,readObservedLease,mediateFixture,now=()=>Math.floor(Date.now()/1000)}){
 const p=freezePolicy(policy);
 need([verifierFactory,readVerifiedAuthority,readVerifiedGitHub,claimAndObserveLease,readObservedLease,mediateFixture,now].every(f=>typeof f==='function')&&claimAndObserveLease!==readObservedLease);
 const verify=new Map(p.operations.map(op=>[op.digest,verifierFactory(claimPolicy(p,op))]));
 need([...verify.values()].every(f=>typeof f==='function'));
 // Local attempts only aid accidental concurrent retries; durable claims are authoritative across restarts.
 const attempted=new Set();
 return async ({token,request}={})=>{
  let started=false;
  try{
   need(keys(request,['runNonce','operationDigest'])&&request.runNonce===p.runNonce&&hex(request.operationDigest));
   const op=p.operations.find(o=>o.digest===request.operationDigest);need(op&&!attempted.has(op.digest));
   need(typeof token==='string'&&token.length<=20000);
   const b=binding(p,op),bindingDigest=hash(JSON.stringify(b));
   const tokenReader=verify.get(op.digest);
   const identity=tokenReader(token);
   need(identity?.runId===p.runId&&identity.attempt==='1'&&identity.checkRunId===p.checkRunId&&typeof identity.jti==='string'&&/^[A-Za-z0-9_-]{16,128}$/.test(identity.jti));
   const jtiDigest=hash(identity.jti),tokenDigest=hash(token);
   async function observeAuthority(){
    const t=now();need(Number.isSafeInteger(t));
    authorityMatches(await readVerifiedAuthority(b),b,t);
    githubMatches(await readVerifiedGitHub(b),p,t);
    const again=tokenReader(token);need(again?.jti===identity.jti&&again.runId===identity.runId&&again.attempt===identity.attempt&&again.checkRunId===identity.checkRunId);
   }
   await observeAuthority();
   if(attempted.has(op.digest))return gate('held_for_reconciliation');
   attempted.add(op.digest);started=true;
   // Trusted transaction combines durable JTI uniqueness, signed operation lease uniqueness,
   // current grant/revocation, exact bound dispatch, and Primary's capacity predebit.
   // No external effect, no automatic retry if outcome unclear.
   const claim=Object.freeze({binding:b,bindingDigest,jtiDigest,tokenDigest});
   const receipt=await claimAndObserveLease(claim);
   need(receipt?.committed===true&&receipt.bindingDigest===bindingDigest&&receipt.jtiDigest===jtiDigest&&hex(receipt.receiptDigest)&&receipt.status==='fixture-lease-held'&&receipt.retry===false);
   const observed=await readObservedLease(claim,receipt.receiptDigest);
   need(observed?.independentlyObserved===true&&observed.bindingDigest===bindingDigest&&observed.jtiDigest===jtiDigest&&observed.receiptDigest===receipt.receiptDigest&&observed.operationKind===op.kind&&observed.current===true&&observed.revoked===false);
   await observeAuthority();
   // No bearer or caller URL reaches this mediator. It takes signed descriptor digest only.
   // Real mediator must consume the lease atomically, recheck revocation, and enforce exact body caps.
   const result=await mediateFixture(Object.freeze({binding:b,bindingDigest,receiptDigest:receipt.receiptDigest}));
   need(result?.fixtureOnly===true&&result?.brokerMediated===true&&result?.receiptDigest===receipt.receiptDigest);
   // Do not return provider credentials, native JWTs, arbitrary data, acceptance or terminal claims.
   return Object.freeze({...gate('fixture_mediated'),receiptDigest:receipt.receiptDigest});
  }catch{return gate(started?'held_for_reconciliation':'denied')}
 };
}
