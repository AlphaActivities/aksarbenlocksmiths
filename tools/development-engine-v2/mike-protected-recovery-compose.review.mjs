// Review only. No deployed execution entrypoint. Compose the real trusted
// input boundaries for private Mike 8019 staging, without permitting callers
// to inject an unchecked authorization result or registration record.
import {makeMikeRecoveryDatabasePorts} from './mike-recovery-database.review.mjs';
import {makeMikeProtectedSignerReaders} from './mike-protected-signer-source.review.mjs';
import {makeProtectedMikePlanPorts} from './mike-protected-plan-ports.review.mjs';
import {composeCapacityGatedMikeRecovery} from './mike-capacity-recovery-compose.review.mjs';
import {makeMikeOriginalEvidenceGate} from './mike-original-8019-evidence-gate.review.mjs';
export function composeProtectedMikeRecovery(env,deps){
 if(env?.ALPHA_V2_MIKE_EVIDENCE_ENABLED!=='1')throw Error('Mike execution disabled');
 if(typeof deps?.fetchGitHubAuthenticated!=='function' ||
    typeof deps?.estimate!=='function' ||
    typeof deps?.postgres!=='function')throw Error('Protected recovery capabilities missing');
 // A stored object's existence does not prove the original 8019 screenshot.
 // The independent checksum reader, metadata authenticator and private bytes
 // must all be present before any admission, claim or provider launch.
 const originalEvidence=makeMikeOriginalEvidenceGate({
  readAuthenticatedCheckpoint:deps?.readAuthenticatedCheckpoint,
  authenticateCheckpoint:deps?.authenticateCheckpoint,
  storage:deps?.storage
 });
 const database=makeMikeRecoveryDatabasePorts(env,deps.postgres);
 const signerReaders=makeMikeProtectedSignerReaders({
   fetchAuthenticated:deps.fetchGitHubAuthenticated
 });
 const verified=makeProtectedMikePlanPorts({
   ...signerReaders,readOriginal:database.readOriginal,
   estimate:deps.estimate,now:deps.now
 });
 // The only authorization and plan resolvers admitted here come from the
 // protected signer plus preexisting private 8019 registration.
 return composeCapacityGatedMikeRecovery(env,{
   ...deps,
   // Recovery remains blocked if the existing 390 PNG cannot be read and
   // authenticated with a checksum from an independent trusted authority.
   resolveVerifiedPlan:async request=>{
    const plan=await verified.resolveVerifiedPlan(request);
    await originalEvidence(plan);
    return plan;
   },
   verifyAuthorization:async(request,priorPlan)=>{
    const plan=await verified.verifyAuthorization(request,priorPlan);
    await originalEvidence(plan);
    return plan;
   }
 });
}
