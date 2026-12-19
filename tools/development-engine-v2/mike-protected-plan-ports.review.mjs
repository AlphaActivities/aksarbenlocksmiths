// Review-only bridge from independently published signer files to one immutable
// Mike 8019 recovery plan. All readers must be independently authenticated.
// The signer head and both files must refer to the same signer revision.
import {verifyProtectedMikeGrant} from './mike-protected-signed-grant.review.mjs';
import {limits} from './mike-capacity.review.mjs';
const expectedOriginalSigner='e944d70f9fdf835989c062e1c8df6a97dc15fe15';
const validDigest=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const validCommit=s=>typeof s==='string'&&/^[a-f0-9]{40}$/.test(s);
function sameEstimate(a,b){
 return Object.keys(limits).every(k=>a?.[k]===b?.[k]);
}
export function makeProtectedMikePlanPorts(deps){
 const names=['readSignerHead','readPublishedAt','readRevocationsAt','readOriginal','estimate'];
 if(names.some(k=>typeof deps?.[k]!=='function') || (deps.now!==undefined&&typeof deps.now!=='function'))
   throw Error('Missing independent signer or database capability');
 const now=deps.now??Date.now;
 async function resolveVerifiedPlan(request){
   if(request?.assignmentId!=='8019'||!validDigest(request.grantDigest)||
     !validDigest(request.originalManifest)||
     request.originalInstance!=='alpha-v2-8019-'+request.originalManifest)
     throw Error('Invalid Mike recovery request');
   const head=await deps.readSignerHead();
   if(!validCommit(head))throw Error('Untrusted signer revision');
   // Read the published signature and latest available revocation file from
   // one protected signer commit, never from an arbitrary caller-supplied URL.
   const [artifact,revocations]=await Promise.all([
     deps.readPublishedAt(head),deps.readRevocationsAt(head)
   ]);
   const verified=await verifyProtectedMikeGrant(artifact,revocations,now());
   if(verified.scope!=='mike-private-staging'||verified.production!==false||
     verified.additionalSpend!==0||!verified.assignmentIds.includes('8019')||
     verified.grantDigest!==request.grantDigest)throw Error('Protected grant does not match recovery request');
   const original=await deps.readOriginal('8019');
   if(original?.assignment_id!=='8019'||original.manifest_digest!==request.originalManifest||
     original.instance_id!==request.originalInstance||
     original.signer_commit!==expectedOriginalSigner)throw Error('Original 8019 registration mismatch');
   const amount=await deps.estimate(Object.freeze({
     assignmentId:'8019',grantDigest:verified.grantDigest,
     originalManifest:original.manifest_digest,originalInstance:original.instance_id
   }));
   if(!amount||Object.keys(amount).length!==Object.keys(limits).length||
      Object.keys(limits).some(k=>!Number.isSafeInteger(amount[k])||
         amount[k]<=0||amount[k]>limits[k]))
     throw Error('Invalid trusted resource estimate');
   if(await deps.readSignerHead()!==head)throw Error('Protected signer revision changed during verification');
   return Object.freeze({
     assignmentId:'8019',originalInstance:original.instance_id,
     originalManifest:original.manifest_digest,grantDigest:verified.grantDigest,
     signerHead:head,grantId:verified.grantId,grantExpiresAt:verified.expiresAt,
     estimate:Object.freeze({...amount})
   });
 }
 // This deliberately re-reads the protected signer publication and original
 // registration before every authorization-sensitive step.
 async function verifyAuthorization(request,priorPlan){
   const next=await resolveVerifiedPlan(request);
   if(priorPlan&&(next.grantId!==priorPlan.grantId||
       next.grantDigest!==priorPlan.grantDigest||
       next.signerHead!==priorPlan.signerHead||
       next.originalManifest!==priorPlan.originalManifest||
       next.originalInstance!==priorPlan.originalInstance||
       !sameEstimate(next.estimate,priorPlan.estimate)))
     throw Error('Authorization or estimate changed during execution');
   return next;
 }
 return Object.freeze({resolveVerifiedPlan,verifyAuthorization});
}
