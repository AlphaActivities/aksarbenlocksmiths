import assert from 'node:assert/strict';
import test from 'node:test';
import { navigationGitHub } from './trusted-runtime/navigation-github.mjs';

const sha = '1'.repeat(40);
const runId = 123;
const repo = { full_name: 'AlphaActivities/aksarbenlocksmiths' };
const branch = 'dev/v2-crm-navigation';
const run = {
  id: runId, repository: repo, head_repository: repo, head_branch: branch, head_sha: sha,
  workflow_id: 434015103, event: 'push', status: 'completed', conclusion: 'success'
};
const steps = ['Build, validate, and test', 'Upload sanitized QA evidence'].map(name =>
  ({ name, status: 'completed', conclusion: 'success' }));
const qa = { run_id: runId, name: 'qa', status: 'completed', conclusion: 'success', steps };

function client(...data) {
  const calls = [];
  const api = navigationGitHub({ fetcher: async (url, options) => {
    calls.push(url.href);
    assert.equal(url.hostname, 'api.github.com');
    assert.equal(options.redirect, 'manual');
    assert.equal(options.headers.Authorization, undefined);
    return Response.json(data.shift());
  } });
  return { qa: details => api.qa({ client: 'mike', sha, ...details }), calls };
}

const ref = { ref: 'refs/heads/' + branch, object: { sha } };
test('accepts only the pinned workflow, exact branch tip, commit and completed QA steps', async () => {
  const github = client(ref, { workflow_runs: [run] }, { jobs: [qa] });
  assert.deepEqual(await github.qa(), { status: 'passed', sha, runId });
  assert.match(github.calls[1], /head_sha=1{40}/);
});

test('refuses stale refs and preserves pending runs', async () => {
  assert.deepEqual(await client({ ...ref, object: { sha: '2'.repeat(40) } }).qa(), { status: 'stale' });
  assert.deepEqual(await client(ref, { workflow_runs: [{ ...run, head_sha: '2'.repeat(40) }] }).qa(),
    { status: 'pending' });
  assert.deepEqual(await client(ref, { workflow_runs: [{ ...run, status: 'in_progress' }] }).qa(),
    { status: 'pending' });
});

test('refuses another workflow, a fork, and excluded clients', async () => {
  const github = client(ref, { workflow_runs: [
    { ...run, workflow_id: 430780820 }, { ...run, head_repository: { full_name: 'another/fork' } }
  ] });
  assert.deepEqual(await github.qa(), { status: 'pending' });
  await assert.rejects(github.qa({ client: 'missy' }), /outside/);
});

test('reports failed builds and successful runs with missing steps separately', async () => {
  assert.deepEqual(await client(ref, { workflow_runs: [{ ...run, conclusion: 'failure' }] }).qa(),
    { status: 'failed', runId });
  assert.deepEqual(await client(ref, { workflow_runs: [run] }, { jobs: [{ ...qa, steps: [] }] }).qa(),
    { status: 'incomplete', runId });
});
