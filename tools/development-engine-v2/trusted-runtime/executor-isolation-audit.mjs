// Read-only diagnostic. Never return credentials or raw API responses.
export async function auditExecutorIsolation({readInstallation,readCloudflarePolicy,signerRepositoryId}) {
  if (!Number.isSafeInteger(signerRepositoryId) || signerRepositoryId <= 0) throw Error('Invalid signer repository ID');
  const installation = await readInstallation();
  const github = installation?.repositorySelection === 'selected' &&
    installation?.complete === true &&
    Array.isArray(installation.repositoryIds) &&
    !installation.repositoryIds.includes(signerRepositoryId) &&
    installation.repositoryIds.length === 1 &&
    installation.repositoryIds[0] === 1031468590 &&
    installation.permissions?.contents === 'write' &&
    Object.keys(installation.permissions).every(k => ['contents','metadata'].includes(k));
  const policy = await readCloudflarePolicy();
  // A token validity response is not evidence of effective policy.
  const cloudflare = policy?.effectivePolicyVerified === true &&
    policy?.canManageGitHubCredentials === false &&
    policy?.canModifyIndependentSigner === false;
  return {github:github === true,cloudflare:cloudflare === true,passed:github === true && cloudflare === true};
}
