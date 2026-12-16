// Review only. No live entry point or authorization bypass.
import {makeMikeRecoveryDatabasePorts} from './mike-recovery-database.review.mjs';
import {reconcileRecoveryLaunch} from './mike-recovery-launch-adapter.review.mjs';
export function composeMikeRecovery(env, {postgres, verifyAuthorization, lookup, createUnique}) {
  if (env?.ALPHA_V2_MIKE_EVIDENCE_ENABLED !== '1') throw Error('Mike evidence execution disabled');
  if ([verifyAuthorization, lookup, createUnique].some(fn => typeof fn !== 'function')) throw Error('Recovery providers unavailable');
  const database = makeMikeRecoveryDatabasePorts(env, postgres);
  return input => reconcileRecoveryLaunch(input, {...database, verifyAuthorization, lookup, createUnique});
}
