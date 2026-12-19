// Review only: dependencies must independently verify authorization and provider identity.
export async function reconcileRecoveryLaunch(input, deps) {
  const {assignmentId, originalInstance, originalManifest, grantDigest} = input;
  if (assignmentId !== '8019' || !originalInstance ||
      !/^[a-f0-9]{64}$/.test(originalManifest ?? '') ||
      !/^[a-f0-9]{64}$/.test(grantDigest ?? '')) throw new Error('Invalid recovery identity');
  const instanceId = 'alpha-v2-recovery-8019-' + grantDigest;
  await deps.verifyAuthorization(input);
  const claim = await deps.claim(input);
  if (claim?.assignmentId !== assignmentId || claim.instanceId !== instanceId ||
      !['claimed','launched','completed'].includes(claim.state)) throw new Error('Conflicting recovery claim');
  // Completed claims cannot be accepted from the claim store alone.
  // The durable completion receipt and matching identity must be verified by
  // an independent, read-only provider. Never report success on a stale claim.
  if (claim.state === 'completed') {
    if (typeof deps.verifyCompletion !== 'function') throw new Error('Completion verifier unavailable');
    await deps.verifyAuthorization(input);
    const receipt = await deps.verifyCompletion({assignmentId, instanceId, grantDigest});
    if (receipt?.status !== 'verified' || receipt.assignmentId !== assignmentId ||
        receipt.instanceId !== instanceId || receipt.grantDigest !== grantDigest ||
        !/^[a-f0-9]{64}$/.test(receipt.visualEvidenceDigest ?? '')) {
      throw new Error('Completion reconciliation required');
    }
    await deps.verifyAuthorization(input);
    return receipt;
  }
  let observed = await deps.lookup(instanceId);
  if (observed.status === 'not_found' && claim.state === 'claimed') {
    await deps.verifyAuthorization(input);
    const permit = await deps.consumeIntent({instanceId, grantDigest});
    if (permit?.instanceId !== instanceId || permit.grantDigest !== grantDigest || typeof permit.acquired !== 'boolean') throw Error('Invalid launch permit');
    if (permit.acquired) {
      await deps.verifyAuthorization(input);
      try { await deps.createUnique(instanceId, input); } catch { /* Reconcile ambiguous creation. */ }
    }
    observed = await deps.lookup(instanceId);
  }
  if (observed.status !== 'found' || observed.instanceId !== instanceId ||
      observed.grantDigest !== grantDigest || observed.assignmentId !== assignmentId)
    throw new Error('Provider reconciliation required');
  await deps.verifyAuthorization(input);
  return deps.confirm({assignmentId, instanceId, grantDigest});
}
