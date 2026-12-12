export function makeMikeActiveWorkerReader({accountId,token,fetcher=fetch}) {
  if (!/^[a-f0-9]{32}$/.test(accountId || '') || typeof token !== 'string' || !token.trim()) throw Error('Cloudflare verification credentials required');
  return async function readActiveWorker(name) {
    if (name !== 'aksarben-admin-review') throw Error('Worker outside Mike staging scope');
    const response = await fetcher('https://api.cloudflare.com/client/v4/accounts/'+accountId+'/workers/scripts/aksarben-admin-review/deployments', {
      method:'GET', redirect:'error', headers:{Authorization:'Bearer '+token,Accept:'application/json'}
    });
    if (!response.ok) throw Error('Cloudflare deployment verification failed: '+response.status);
    const data = await response.json();
    const versions = data?.result?.deployments?.[0]?.versions;
    if (data?.success !== true || !Array.isArray(versions) || versions.length !== 1) return null;
    const entry = versions[0];
    if (entry.percentage !== 100 || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(entry.version_id || '')) return null;
    return {version:entry.version_id,percentage:100};
  };
}
