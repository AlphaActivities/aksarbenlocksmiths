// Bridge the browser and predecessor deployment lookup contracts.
export function makeMikeDeploymentBridge({ readVerifiedDeployment, openVersionAssets }) {
  if (typeof readVerifiedDeployment !== 'function' || typeof openVersionAssets !== 'function') {
    throw new TypeError('Trusted deployment and asset providers required');
  }
  return async function readDeployment(commitOrIdentity, versionArg) {
    const commit = typeof commitOrIdentity === 'object' && commitOrIdentity !== null
      ? commitOrIdentity.commit : commitOrIdentity;
    const version = typeof commitOrIdentity === 'object' && commitOrIdentity !== null
      ? commitOrIdentity.version : versionArg;
    if (!/^[a-f0-9]{40}$/.test(commit || '') || typeof version !== 'string' || !version.trim()) {
      throw new Error('Exact deployment identity required');
    }
    async function verifyVersion() {
      const result = await readVerifiedDeployment({ commit, version });
      if (result?.verified !== true || result.commit !== commit || result.version !== version) {
        throw new Error('Private staging deployment identity mismatch');
      }
      return true;
    }
    await verifyVersion();
    const assets = await openVersionAssets({ commit, version });
    if (assets?.commit !== commit || assets?.version !== version || typeof assets.readAsset !== 'function') {
      throw new Error('Version-bound asset provider required');
    }
    return {
      receipt: { state: 'verified', sha: commit, version },
      async readAsset(path) {
        // The actual service asset reader checks its pinned version before and
        // after each response. Full provider/CI checks still bracket the capture.
        if (assets.versionPinned !== true) await verifyVersion();
        const asset = await assets.readAsset(path);
        if (assets.versionPinned !== true) await verifyVersion();
        return asset;
      },
      verifyVersion
    };
  };
}
