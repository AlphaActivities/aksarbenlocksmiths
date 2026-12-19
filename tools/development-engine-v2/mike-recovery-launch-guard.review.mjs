// Review only. The intent store must atomically consume a unique durable launch permit.
export async function launchOnce({instanceId,input}, {consumeIntent,createUnique,lookup,verifyAuthorization}) {
 if (!/^alpha-v2-recovery-8019-[a-f0-9]{64}$/.test(instanceId) || instanceId !== 'alpha-v2-recovery-8019-'+input?.grantDigest || input?.assignmentId !== '8019') throw new Error('Invalid identity');
 await verifyAuthorization(input);
 const permit=await consumeIntent({instanceId,grantDigest:input.grantDigest});
 if (permit?.acquired === true && permit.instanceId === instanceId && permit.grantDigest === input.grantDigest) {
  await verifyAuthorization(input);
  try { await createUnique(instanceId,input); } catch { /* Never issue another create after ambiguous outcome. */ }
 }
 const observed=await lookup(instanceId);
 if(observed?.status !== 'found' || observed.instanceId !== instanceId || observed.assignmentId !== '8019' || observed.grantDigest !== input.grantDigest) throw new Error('Manual reconciliation required; no repeat launch');
 return observed;
}
