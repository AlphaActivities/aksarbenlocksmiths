import { admitMikeRecovery } from './mike-capacity-admission.review.mjs';
import { reconcileMikeCapacity } from './mike-capacity-reconciliation.review.mjs';
import { makeMikeCapacityRefresh } from './mike-capacity-refresh.review.mjs';
import { makeMikeCapacityReservation, makeMikeCapacityResume, makeMikeCapacityLookup } from './mike-capacity-database.review.mjs';
import { composeMikeCloudflareRecovery } from './mike-recovery-compose.review.mjs';

// Review only. A held reservation can be resumed only after an authoritative
// lookup and a fresh SQL validation. Neither step is permission to launch:
// the separate durable launch intent is consumed by the recovery runner.
export async function admitMikeHeldOrFresh({grantDigest,estimate}, ports) {
  const id='mike-'+grantDigest;
  await ports.refresh();
  await ports.verifyAuthorization();
  const state=await reconcileMikeCapacity({grantDigest,estimate},{
    lookup:ports.lookup,verifyAuthorization:ports.verifyAuthorization
  });
  if(state.state==='settled') throw new Error('capacity reservation settled');
  await ports.verifyAuthorization();
  if(state.state==='held') return ports.resume(id,estimate);
  if(state.state==='absent') return ports.reserve(id,estimate);
  throw new Error('unrecognized capacity state');
}

// Trusted plan resolution must verify signatures, scope, revocation and the
// resource estimate before returning a plan. No execution entrypoint is live.
export function composeCapacityGatedMikeRecovery(env, ports) {
  if (env?.ALPHA_V2_MIKE_EVIDENCE_ENABLED !== '1') throw new Error('Mike execution disabled');
  if (typeof ports?.resolveVerifiedPlan !== 'function' || typeof ports?.readProvider !== 'function' ||
      typeof ports?.verifyAuthorization !== 'function' ||
      typeof ports?.capacitySql !== 'function' || ports.capacitySql === ports.telemetrySql) {
    throw new Error('Missing or shared trusted capacity ports');
  }
  const refresh = makeMikeCapacityRefresh({readProvider: ports.readProvider, sql: ports.telemetrySql});
  const reserve = makeMikeCapacityReservation(ports.capacitySql);
  const resume = makeMikeCapacityResume(ports.capacitySql);
  const lookup = makeMikeCapacityLookup(ports.capacitySql);
  return async input => {
    const request = Object.freeze({...input});
    const plan = await ports.resolveVerifiedPlan(request);
    if (!plan || plan.assignmentId !== '8019' || request.assignmentId !== '8019' ||
        plan.grantDigest !== request.grantDigest ||
        plan.originalManifest !== request.originalManifest ||
        plan.originalInstance !== request.originalInstance) throw new Error('Plan identity mismatch');
    const verifyAuthorization=()=>ports.verifyAuthorization(request,plan);
    // Every provider step must revalidate the SAME signed grant, signer
    // revision, original registration and estimate as the admitted plan.
    const recover=composeMikeCloudflareRecovery(env,{...ports,
      verifyAuthorization:()=>ports.verifyAuthorization(request,plan)});
    return admitMikeRecovery({grantDigest: request.grantDigest, estimate: plan.estimate}, {
      reserve: (_, estimate) => admitMikeHeldOrFresh({grantDigest:request.grantDigest,estimate},
        {refresh,verifyAuthorization,lookup,reserve,resume}),
      verifyAuthorization,
      execute: () => recover(request)
    });
  };
}
