// Review only. Inject a restricted authenticated fetch and independent authorization verifier.
export function recoveryCloudflare({accountId, fetchAuthenticated, verifyAuthorization}) {
  if (!/^[a-f0-9]{32}$/.test(accountId)) throw new Error('Invalid account');
  const base = 'https://api.cloudflare.com/client/v4/accounts/' + accountId + '/workflows/alpha-v2-mike-staging-evidence/instances';
  const valid = id => /^alpha-v2-recovery-8019-[a-f0-9]{64}$/.test(id);
  return {
    async lookup(id) {
      if (!valid(id)) throw new Error('Invalid instance');
      const response = await fetchAuthenticated(base + '/' + id, {method:'GET'});
      const body = await response.json();
      if (response.status === 404 && body.errors?.some(e => e.code === 10400)) return {status:'not_found'};
      if (!response.ok || body.success !== true) throw new Error('Lookup failed');
      const p = body.result?.params;
      if (p?.assignmentId !== '8019' || id !== 'alpha-v2-recovery-8019-' + p.grantDigest) throw new Error('Provider identity mismatch');
      return {status:'found',instanceId:id,assignmentId:p.assignmentId,grantDigest:p.grantDigest};
    },
    async createUnique(id,input) {
      if (!valid(id) || input.assignmentId !== '8019' || id !== 'alpha-v2-recovery-8019-' + input.grantDigest) throw new Error('Invalid recovery request');
      await verifyAuthorization(input);
      const response = await fetchAuthenticated(base,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({instance_id:id,params:JSON.stringify({assignmentId:input.assignmentId,grantDigest:input.grantDigest,originalInstance:input.originalInstance,originalManifest:input.originalManifest})})});
      const result = await response.json();
      if (!response.ok || result?.success !== true || result.result?.id !== id ||
          !['queued','running','paused','complete','waiting','waitingForPause'].includes(result.result?.status))
        throw new Error('Create requires reconciliation');
    }
  };
}
