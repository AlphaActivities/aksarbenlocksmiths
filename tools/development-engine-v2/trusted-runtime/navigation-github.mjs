const targets = Object.freeze({
  mike: Object.freeze({ repo: 'aksarbenlocksmiths', workflow: 434015103 }),
  juan: Object.freeze({ repo: 'Rodents-Extermination', workflow: 434015124 }),
  darcy: Object.freeze({ repo: 'Pulse-of-divinity', workflow: 434015151 })
});
const branch = 'dev/v2-crm-navigation';
const shaPattern = /^[a-f0-9]{40}$/;

export function navigationGitHub({ fetcher = fetch } = {}) {
  async function read(repo, route, query) {
    const url = new URL('https://api.github.com/repos/AlphaActivities/' + repo + route);
    for (const [key, value] of Object.entries(query ?? {})) url.searchParams.set(key, value);
    const response = await fetcher(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(10_000),
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'alpha-v2-trusted-runner' }
    });
    if (response.status >= 300 && response.status < 400) throw Error('GitHub redirect refused');
    if (!response.ok) throw Error('GitHub read failed (' + response.status + ')');
    return response.json();
  }

  return {
    async qa({ client, sha }) {
      const target = Object.hasOwn(targets, client) ? targets[client] : null;
      if (!target || !shaPattern.test(sha ?? '')) throw Error('Candidate is outside the navigation scope');
      const { repo, workflow } = target;
      const ref = await read(repo, '/git/ref/heads/' + branch);
      if (ref.ref !== 'refs/heads/' + branch || ref.object?.sha !== sha) return { status: 'stale' };

      const result = await read(repo, '/actions/workflows/' + workflow + '/runs', {
        branch, head_sha: sha, per_page: '10'
      });
      if (!Array.isArray(result.workflow_runs)) throw Error('Missing GitHub workflow evidence');
      const runs = result.workflow_runs.filter(run =>
        run.workflow_id === workflow && run.head_branch === branch && run.head_sha === sha &&
        run.repository?.full_name === 'AlphaActivities/' + repo &&
        run.head_repository?.full_name === 'AlphaActivities/' + repo &&
        run.event === 'push' && Number.isSafeInteger(run.id) && run.id > 0
      );
      const run = runs.sort((a, b) => b.id - a.id)[0];
      if (!run || run.status !== 'completed') return { status: 'pending' };
      if (run.conclusion !== 'success') return { status: 'failed', runId: run.id };
      const { jobs } = await read(repo, '/actions/runs/' + run.id + '/jobs');
      if (!Array.isArray(jobs)) throw Error('Missing GitHub job evidence');
      const qa = jobs.find(job => job.run_id === run.id && job.name === 'qa' &&
        job.status === 'completed' && job.conclusion === 'success');
      const required = ['Build, validate, and test', 'Upload sanitized QA evidence'];
      if (!qa || !required.every(name => qa.steps?.some(step =>
        step.name === name && step.status === 'completed' && step.conclusion === 'success'
      ))) return { status: 'incomplete', runId: run.id };
      return { status: 'passed', runId: run.id, sha };
    }
  };
}
