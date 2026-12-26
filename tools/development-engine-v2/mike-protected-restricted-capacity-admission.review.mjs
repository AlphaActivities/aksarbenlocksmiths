// Review-only restricted capacity bridge; no HTTP/Workflow entrypoint or launch port.
// The provider adapters and role-isolated SQL functions must be independently reviewed and
// installed by trusted server code. No live binding/credential is supplied here.
import {limits} from './mike-capacity.review.mjs';
import {reconcileMikeCapacity} from './mike-capacity-reconciliation.review.mjs';
import {makeMikeVerifiedCapacityEvidence} from './mike-capacity-evidence.review.mjs';
import {makeMikeRestrictedTelemetryPublisher,makeMikeRestrictedReservationPorts,makeMikeRestrictedAccountingPorts} from './mike-capacity-restricted-ports.review.mjs';
import {makeMikeRecoveryDatabasePorts} from './mike-recovery-database.review.mjs';
import {makeMikeProtectedSignerReaders} from './mike-protected-signer-source.review.mjs';
import {makeProtectedMikePlanPorts} from './mike-protected-plan-ports.review.mjs';
import {makeMikeOriginalEvidenceGate} from './mike-original-8019-evidence-gate.review.mjs';
const keys=Object.freeze(Object.keys(limits)),digest=/^[a-f0-9]{64}$/;
const exact=(o,fields)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===fields.length&&fields.every(k=>Object.hasOwn(o,k));
const gate=env=>{
 if(env?.ALPHA_V2_MIKE_EVIDENCE_ENABLED!=='1'||env?.ALPHA_V2_MIKE_CAPACITY_REVIEW_ENABLED!=='1')throw Error('Restricted Mike capacity review disabled');
};
function identity(request){
 if(!exact(request,['assignmentId','grantDigest','originalManifest','originalInstance'])||request.assignmentId!=='8019'||!digest.test(request.grantDigest??'')||!digest.test(request.originalManifest??'')||request.originalInstance!=='alpha-v2-8019-'+request.originalManifest)throw Error('Invalid restricted Mike review request');
 return Object.freeze({...request});
}
function budget(plan,input){
 if(!plan||plan.assignmentId!==input.assignmentId||plan.grantDigest!==input.grantDigest||plan.originalManifest!==input.originalManifest||plan.originalInstance!==input.originalInstance||!exact(plan.estimate,keys)||keys.some(k=>!Number.isSafeInteger(plan.estimate[k])||plan.estimate[k]<=0||plan.estimate[k]>limits[k]))throw Error('Protected restricted capacity plan mismatch');
 return Object.freeze(Object.fromEntries(keys.map(k=>[k,plan.estimate[k]])));
}
function result(state,id){
 return Object.freeze({state,requestId:id,executionAuthorized:false,launchAuthorized:false,migrationAuthorized:false});
}
// This lower-layer factory receives *trusted protected resolver* only from the outer factory
// (or from synthetic tests). Never bind it to a request-controlled resolver.
export function composeRestrictedMikeCapacityReviewPorts(env,deps){
 gate(env);
 const {resolveVerifiedPlan,verifyAuthorization,telemetrySql,reservationSql,accountingSql,evidenceConfig}=deps??{};
 if(typeof resolveVerifiedPlan!=='function'||typeof verifyAuthorization!=='function'||[telemetrySql,reservationSql,accountingSql].some(sql=>typeof sql!=='function')||new Set([telemetrySql,reservationSql,accountingSql]).size!==3||!evidenceConfig)throw Error('Missing separate restricted capacity ports');
 // Snapshot trusted dependencies now; no network/SQL or public-key parsing until a verified plan.
 const config=Object.freeze({...evidenceConfig,pinnedSources:Object.freeze(Object.fromEntries(keys.map(k=>[k,Object.freeze({...evidenceConfig.pinnedSources?.[k]})]))),meterKey:Object.freeze({...evidenceConfig.meterKey}),terminalKey:Object.freeze({...evidenceConfig.terminalKey})});
 const ports=makeMikeRestrictedReservationPorts(reservationSql);
 async function context(raw){
  gate(env);
  const request=identity(raw);
  const plan=await resolveVerifiedPlan(request),estimate=budget(plan,request),id='mike-'+request.grantDigest;
  const authorize=async()=>{
   gate(env);
   const next=await verifyAuthorization(request,plan),amount=budget(next,request);
   if(keys.some(k=>amount[k]!==estimate[k]))throw Error('Protected capacity estimate changed');
  };
  await authorize();
  // These readers separately verify signed meter and terminal evidence and pinned sources.
  const evidence=await makeMikeVerifiedCapacityEvidence(config);
  const publish=makeMikeRestrictedTelemetryPublisher({sql:telemetrySql,readers:evidence.readers,pinnedSources:config.pinnedSources,expectedPinDigest:config.sourcePinDigest,now:config.now});
  const accounting=makeMikeRestrictedAccountingPorts({sql:accountingSql,verifyTerminalEvidence:evidence.verifyTerminalEvidence,now:config.now});
  const lookup=()=>reconcileMikeCapacity({grantDigest:request.grantDigest,estimate},{lookup:ports.lookup,verifyAuthorization:authorize});
  const fresh=async()=>{
   await authorize();const p=await publish();
   if(p?.published!==true)throw Error('Restricted telemetry not published; do not reserve or retry automatically');
   await authorize();
  };
  return {request,estimate,id,authorize,lookup,fresh,accounting};
 }
 return Object.freeze({
  async prepare(raw){
   const c=await context(raw);
   const row=await c.lookup();
   if(row.state==='terminal'||row.state==='settled')return result(row.state,c.id);
   await c.fresh();
   // Reconcile after publishing, so a concurrent change cannot be ignored.
   const current=await c.lookup();
   if(current.state==='terminal'||current.state==='settled')return result(current.state,c.id);
   await c.authorize();
   const admitted=current.state==='absent'?await ports.reserve(c.id,c.estimate):await ports.resume(c.id,c.estimate);
   if(admitted!==true)throw Error('Restricted capacity hold denied; no retry');
   await c.authorize();
   // A hold is NOT permission for launch or provider operations. No execution port.
   return result('held',c.id);
  },
  async recordTerminal(raw){
   const c=await context(raw),row=await c.lookup();
   if(row.state==='settled')return result('settled',c.id);
   if(row.state!=='held'&&row.state!=='terminal')throw Error('No matching held capacity');
   await c.authorize();
   if(await c.accounting.recordTerminal(c.id)!==true)throw Error('Terminal evidence not recorded; reconcile');
   return result('terminal',c.id);
  },
  async settle(raw){
   const c=await context(raw),row=await c.lookup();
   if(row.state==='settled')return result('settled',c.id);
   if(row.state!=='terminal')throw Error('Terminal evidence not recorded');
   await c.fresh();
   if(await c.accounting.settle(c.id)!==true)throw Error('Coverage insufficient or result uncertain; preserve hold');
   return result('settled',c.id);
  }
 });
}
// The outer protected design internally builds the signed-plan and original-evidence
// verifier. It never exposes register/finish/claim/createUnique or an execute function.
export function composeProtectedMikeRestrictedCapacityReview(env,deps){
 gate(env);
 if(typeof deps?.fetchGitHubAuthenticated!=='function'||typeof deps?.estimate!=='function'||typeof deps?.postgres!=='function')throw Error('Protected recovery capabilities missing');
 const originalEvidence=makeMikeOriginalEvidenceGate({readAuthenticatedCheckpoint:deps.readAuthenticatedCheckpoint,authenticateCheckpoint:deps.authenticateCheckpoint,storage:deps.storage});
 const db=makeMikeRecoveryDatabasePorts(env,deps.postgres);
 const readers=makeMikeProtectedSignerReaders({fetchAuthenticated:deps.fetchGitHubAuthenticated});
 const protectedPlan=makeProtectedMikePlanPorts({...readers,readOriginal:db.readOriginal,estimate:deps.estimate,now:deps.now});
 return composeRestrictedMikeCapacityReviewPorts(env,{
  telemetrySql:deps.telemetrySql,reservationSql:deps.reservationSql,accountingSql:deps.accountingSql,evidenceConfig:deps.evidenceConfig,
  resolveVerifiedPlan:async input=>{const p=await protectedPlan.resolveVerifiedPlan(input);await originalEvidence(p);return p;},
  verifyAuthorization:async(input,prior)=>{const p=await protectedPlan.verifyAuthorization(input,prior);await originalEvidence(p);return p;}
 });
}
