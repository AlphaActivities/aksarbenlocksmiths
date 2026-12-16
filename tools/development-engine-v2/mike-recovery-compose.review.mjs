// Review only. No live entry point or authorization bypass.
import {makeMikeRecoveryDatabasePorts} from './mike-recovery-database.review.mjs';
import {reconcileRecoveryLaunch} from './mike-recovery-launch-adapter.review.mjs';
import {recoveryCloudflare} from './mike-recovery-cloudflare.review.mjs';
export function composeMikeRecovery(env, {postgres, verifyAuthorization, lookup, createUnique}) {
  if (env?.ALPHA_V2_MIKE_EVIDENCE_ENABLED !== '1') throw Error('Mike evidence execution disabled');
  if ([verifyAuthorization, lookup, createUnique].some(fn => typeof fn !== 'function')) throw Error('Recovery providers unavailable');
  const database = makeMikeRecoveryDatabasePorts(env, postgres);
  return input => reconcileRecoveryLaunch(input, {...database, verifyAuthorization, lookup, createUnique});
}
export function composeMikeCloudflareRecovery(env, {postgres, verifyAuthorization, accountId, fetchAuthenticated}) {
  if (env?.ALPHA_V2_MIKE_EVIDENCE_ENABLED !== '1') throw Error('Mike evidence execution disabled');
  if ([verifyAuthorization, fetchAuthenticated].some(fn => typeof fn !== 'function')) throw Error('Recovery providers unavailable');
  const provider = recoveryCloudflare({accountId, fetchAuthenticated, verifyAuthorization});
  return composeMikeRecovery(env, {postgres, verifyAuthorization, ...provider});
}
