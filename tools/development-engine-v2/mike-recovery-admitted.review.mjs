// Review only; no live entry point. Trusted estimate and reservation ports required.
import {admitMikeRecovery} from './mike-capacity-admission.review.mjs';
import {reconcileRecoveryLaunch} from './mike-recovery-launch-adapter.review.mjs';
export function makeAdmittedMikeRecovery(deps) {
 for (const key of ['verifyAuthorization','estimate','reserve','claim','lookup','consumeIntent','createUnique','confirm'])
  if(typeof deps?.[key] !== 'function') throw Error('Missing recovery port: '+key);
 return async input => {
  const plan=Object.freeze({...input});
  if(plan.assignmentId!=='8019'||!plan.originalInstance||! /^[a-f0-9]{64}$/.test(plan.originalManifest??'')||! /^[a-f0-9]{64}$/.test(plan.grantDigest??'')) throw Error('Invalid recovery identity');
  await deps.verifyAuthorization(plan);
  const estimate=await deps.estimate(plan);
  return admitMikeRecovery({grantDigest:plan.grantDigest,estimate},{
   reserve:deps.reserve,
   verifyAuthorization:()=>deps.verifyAuthorization(plan),
   execute:()=>reconcileRecoveryLaunch(plan,deps)
  });
 };
}
