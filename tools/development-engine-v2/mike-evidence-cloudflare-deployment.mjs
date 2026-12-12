const account = 'ea4a4dad50a39fabf0db657c6788f924';
const worker = 'aksarben-admin-review';
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
export function makeMikeActiveWorker(env, fetcher = fetch) {
  if (env?.ALPHA_V2_MIKE_EVIDENCE_ENABLED !== '1') throw Error('Mike evidence execution disabled');
  if (env.ALPHA_CLOUDFLARE_ACCOUNT !== account || !env.MIKE_EVIDENCE_DEPLOYMENT_READ_TOKEN) throw Error('Cloudflare identity unavailable');
  return async function readActiveWorker(name) {
    if (name !== worker) throw Error('Worker outside Mike private staging scope');
    const response = await fetcher('https://api.cloudflare.com/client/v4/accounts/'+account+'/workers/scripts/'+worker+'/deployments', {
      method: 'GET', redirect: 'error', headers: {Authorization: 'Bearer '+env.MIKE_EVIDENCE_DEPLOYMENT_READ_TOKEN}
    });
    if (!response.ok) throw Error('Cloudflare deployment read failed: '+response.status);
    const body = await response.json();
    if (body.success !== true) throw Error('Cloudflare deployment read unverified');
    const versions = body.result?.deployments?.[0]?.versions;
    if (!Array.isArray(versions) || versions.length !== 1 || versions[0].percentage !== 100 || !uuid.test(versions[0].version_id ?? '')) return null;
    return {version: versions[0].version_id, percentage: 100};
  };
}
