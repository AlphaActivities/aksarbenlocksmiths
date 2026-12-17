import { admitMikeRecovery } from './mike-capacity-admission.review.mjs';
import { makeMikeCapacityRefresh } from './mike-capacity-refresh.review.mjs';
import { makeMikeCapacityReservation } from './mike-capacity-database.review.mjs';
import { composeMikeCloudflareRecovery } from './mike-recovery-compose.review.mjs';

// Review-only composition. Trusted plan resolution must verify signatures,
// scope, revocation and the resource estimate before returning a plan.
export function composeCapacityGatedMikeRecovery(env, ports) {
  if (env.ALPHA_V2_MIKE_EVIDENCE_ENABLED !== '1') throw new Error('Mike execution disabled');
  if (typeof ports.resolveVerifiedPlan !== 'function' || typeof ports.readProvider !== 'function' ||
      typeof ports.capacitySql !== 'function' || ports.capacitySql === ports.telemetrySql) {
    throw new Error('Missing or shared trusted capacity ports');
  }
  const refresh = makeMikeCapacityRefresh({readProvider: ports.readProvider, sql: ports.telemetrySql});
  const recover = composeMikeCloudflareRecovery(env, ports);
  const reserve = makeMikeCapacityReservation(ports.capacitySql);
  return async input => {
    const request = Object.freeze({...input});
    const plan = await ports.resolveVerifiedPlan(request);
    if (!plan || plan.assignmentId !== '8019' || request.assignmentId !== '8019' ||
        plan.grantDigest !== request.grantDigest ||
        plan.originalManifest !== request.originalManifest ||
        plan.originalInstance !== request.originalInstance) throw new Error('Plan identity mismatch');
    return admitMikeRecovery({grantDigest: request.grantDigest, estimate: plan.estimate}, {
      reserve: async (id, estimate) => {
        await refresh();
        await ports.verifyAuthorization(request);
        return reserve(id, estimate);
      },
      verifyAuthorization: () => ports.verifyAuthorization(request),
      execute: () => recover(request)
    });
  };
}
