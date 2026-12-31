// Review-only protected controller binding. The actual provider adapter and
// owner-signed execution grant remain absent. No environment reads or network.
import {bindGithubStorageRouteReview} from '../mike-github-storage-route-binding.review.mjs';
const H=/^[a-f0-9]{64}$/, C=/^[a-f0-9]{40}$/, ID=/^[1-9][0-9]{0,29}$/;
const need=x=>{if(!x)throw Error('protected controller binding held')};
export const protectedPins=Object.freeze({
 repository:'AlphaActivities/alpha-v2-mike-protected-runner',repositoryId:'1518768736',
 ownerId:'208182325',actorId:'208182325',workflowId:'475014727',
 workflowPath:'.github/workflows/mike-github-private-capture.yml',
 ref:'refs/heads/main',environment:'alpha-v2-mike-private-capture',
 environmentId:'32716199234',environmentNodeId:'EN_kwDOWoaSYM8AAAAHngmVQg',
 subject:'repo:AlphaActivities@208182325/alpha-v2-mike-protected-runner@1518768736:environment:alpha-v2-mike-private-capture',
 visibility:'public',jobName:'capture'
});
const inertBootstrap='37663b2cf4d473aa21ceecd227bca1818e47df8e';
// Dynamic run, check and job facts must be independently observed before any
// future live use. In review they are explicitly synthetic; never inferred.
function runtimeMatches(r,reviewedSha){
 need(r&&r.mode==='disposable-protected-controller-binding-review-only'&&C.test(reviewedSha)&&reviewedSha!==inertBootstrap);
 need(Object.entries(protectedPins).every(([k,v])=>r[k]===v));
 need(r.workflowSha===reviewedSha&&r.sourceSha===reviewedSha&&r.runAttempt==='1'&&r.event==='workflow_dispatch'&&r.refProtected===true);
 need([r.runId,r.checkRunId,r.jobId].every(x=>typeof x==='string'&&ID.test(x)));
 need([r.approvalDigest,r.dispatchDigest].every(x=>typeof x==='string'&&H.test(x)));
}
export async function prepareProtectedStorageOperationReview({plan,phase,width,capture,operation,runtime,reviewedSha,verifyCapture,verifyRuntime,priorWriteTerminal,verifyPriorTerminal}){
 need(['write','readback'].includes(operation)&&typeof verifyRuntime==='function'&&typeof verifyCapture==='function');
 const r=Object.freeze({...runtime});
 runtimeMatches(r,reviewedSha);
 need(await verifyRuntime(r)===true);
 // The existing binding independently verifies the phase capture, canonical
 // plan, release, byte length and digest, immutable key and separate ledger refs.
 const bound=await bindGithubStorageRouteReview({plan,phase,width,capture,verifyCapture});
 const chosen=bound.operations[operation==='write'?0:1],write=bound.operations[0];
 if(operation==='readback'){
   need(typeof verifyPriorTerminal==='function');
   const t=Object.freeze({...priorWriteTerminal});
   need(t.status==='independent-operation-success'&&t.planDigest===plan.digest&&t.slot===write.descriptor.ledgerSlot&&t.operationDigest===write.digest&&H.test(t.proofDigest));
   need(await verifyPriorTerminal(t)===true);
 }else need(priorWriteTerminal===undefined);
 // Never give read-after-write authorization up front. Each broker instance
 // receives exactly one operation with a late-bound, capture-specific digest.
 const p=protectedPins;
 const policy=Object.freeze({
  mode:'disposable-fixture-only',repository:p.repository,repositoryId:p.repositoryId,ownerId:p.ownerId,actorId:p.actorId,
  workflowId:p.workflowId,workflowPath:p.workflowPath,workflowRef:p.repository+'/'+p.workflowPath+'@'+p.ref,
  workflowSha:r.workflowSha,sourceSha:r.sourceSha,ref:p.ref,environment:p.environment,environmentId:p.environmentId,
  environmentNodeId:p.environmentNodeId,visibility:p.visibility,subject:p.subject,jobName:p.jobName,
  runId:r.runId,checkRunId:r.checkRunId,jobId:r.jobId,runNonce:bound.permit.runNonce,grantDigest:bound.permit.grantDigest,
  manifestDigest:bound.permit.manifestDigest,releaseDigest:bound.permit.releaseDigest,approvalDigest:r.approvalDigest,dispatchDigest:r.dispatchDigest,
  operations:Object.freeze([Object.freeze({digest:chosen.digest,kind:chosen.kind,descriptorDigest:chosen.descriptorDigest})])
 });
 return Object.freeze({policy,permit:bound.permit,operation:chosen,reviewOnly:true,executionAuthorized:false,activationAuthorized:false});
}
