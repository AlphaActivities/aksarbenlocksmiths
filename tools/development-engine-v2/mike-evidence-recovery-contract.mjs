// Pure eligibility check only. Never grants authority or performs writes.
// Inputs must come from independently verified provider and database adapters.
export function assessRecovery({original, grant, provider, evidence, completion, now}) {
  const deny = reason => Object.freeze({eligible:false, reason});
  if (!original || original.assignment_id !== '8019') return deny('original-registration-required');
  if (completion !== null) return deny('completion-absent-not-confirmed');
  if (provider?.state !== 'instance_not_found' || provider.instanceId !== original.instance_id) return deny('provider-state-unconfirmed');
  if (!grant || grant.verified !== true || grant.revoked !== false || grant.scope !== 'mike-private-staging' || grant.additionalSpend !== 0 || grant.production !== false) return deny('authorization-required');
  if (grant.assignmentId !== original.assignment_id || grant.originalInstanceId !== original.instance_id || grant.originalManifestDigest !== original.manifest_digest || grant.originalSignerCommit !== original.signer_commit) return deny('authorization-binding-mismatch');
  const expiry = Date.parse(grant.expiresAt);
  const start = Date.parse(grant.notBefore);
  if (!Number.isFinite(now) || !Number.isFinite(expiry) || !Number.isFinite(start) || now < start || now >= expiry) return deny('authorization-window-invalid');
  if (!evidence || evidence.verified !== true || evidence.viewport !== 390 || evidence.phase !== 'before' || evidence.manifestDigest !== original.manifest_digest || !/^[a-f0-9]{64}$/.test(evidence.sha256 || '')) return deny('original-evidence-unverified');
  return Object.freeze({eligible:true, assignmentId:original.assignment_id, originalInstanceId:original.instance_id, evidenceDigest:evidence.sha256});
}
