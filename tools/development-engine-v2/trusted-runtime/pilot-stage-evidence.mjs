const repo = '/repos/AlphaActivities/aksarbenlocksmiths';
const app = 'https://aksarben-admin-review.gta-alpha-activities.workers.dev/admin/';
const workflow = '.github/workflows/cloudflare-staging.yml';

export async function readMikeStagingDeployment(stagingSha, fetcher = fetch, readEvidence) {
  if (!/^[a-f0-9]{40}$/.test(stagingSha ?? '')) throw Error('Invalid staging commit');
  async function github(path) {
    if (readEvidence) return readEvidence(repo + path);
    const response = await fetcher('https://api.github.com' + repo + path, {
      redirect: 'manual', signal: AbortSignal.timeout(10000),
      headers: { Accept:'application/vnd.github+json', 'User-Agent':'alpha-v2-trusted-runner' }
    });
    if ([403,429].includes(response.status) || response.status >= 500) return null;
    if (!response.ok) throw Error('Staging receipt endpoint unavailable');
    return response.json();
  }

  const statuses = await github('/commits/' + stagingSha + '/statuses?per_page=50');
  if (statuses === null) return { status: 'pending' };
  if (!Array.isArray(statuses)) throw Error('Invalid staging status response');
  const status = statuses.find(entry => entry.context === 'alpha-v2/mike-private-staging' &&
    entry.creator?.login === 'github-actions[bot]');
  if (!status || status.state === 'pending') return { status: 'pending' };
  const run = /^https:\/\/github\.com\/AlphaActivities\/aksarbenlocksmiths\/actions\/runs\/([1-9][0-9]*)$/.exec(status.target_url ?? '');
  const version = /^aksarben-admin-review ([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}) access=required$/.exec(status.description ?? '');
  if (status.state !== 'success' || !run || !version || !Number.isSafeInteger(Number(run[1]))) {
    return { status: 'failed' };
  }

  const result = await github('/actions/runs/' + run[1]);
  if (result?.status !== 'completed') return { status: 'pending' };
  if (result.id !== Number(run[1]) || result.head_sha !== stagingSha ||
      result.head_branch !== 'preview/cloudflare' || result.path !== workflow ||
      result.event !== 'push' || result.conclusion !== 'success' ||
      result.repository?.full_name !== 'AlphaActivities/aksarbenlocksmiths') return { status: 'failed' };

  const access = await fetcher(app, { method:'HEAD', redirect:'manual', signal:AbortSignal.timeout(10000) });
  if (access.status !== 302 || !/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com\/cdn-cgi\/access\/login\//i.test(access.headers.get('location') ?? '')) {
    return { status: 'failed' };
  }
  return { status:'success',stagingSha,worker:'aksarben-admin-review',version:version[1],
    runId:Number(run[1]),accessRequired:true };
}
