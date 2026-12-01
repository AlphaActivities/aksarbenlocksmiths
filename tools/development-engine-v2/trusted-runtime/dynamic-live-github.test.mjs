import assert from 'node:assert/strict';
import test from 'node:test';
import { dynamicGitHubTransport } from './dynamic-live-github.mjs';
import { pilotCandidateDigest } from './pilot-ci-adapter.mjs';

const branch = 'dev/development-engine-v2-results';
const workflow = '.github/workflows/alpha-v2-dynamic-browser.yml';
const repo = 'AlphaActivities/aksarbenlocksmiths';
const commit = 'a'.repeat(40);
const base = 'b'.repeat(40);
const approved = {
  batchId: '002', client: 'mike',
  policy: { additionalSpend: 0, productionAllowed: false, noLiveCustomerDataWrites: true,
    stagingOnlyAfterTests: true, stopOnUnverifiedFailure: true, autonomousExecutionRequired: true },
  tasks: [{ position: 1, objective: 'Repair', acceptance: 'Verified', dependsOn: [] }]
};
const files = { 'src/admin/Settings.tsx': 'candidate' };
const envelope = { kind: 'alpha-v2-dynamic-test', batchId: '002', client: 'mike',
  position: 1, base, files, digest: await pilotCandidateDigest(files) };
const receipt = { base, sha: commit, position: 1, digest: envelope.digest };
const content = value => ({ type: 'file', encoding: 'base64', sha: commit,
  content: Buffer.from(value).toString('base64') });

test('reuses the exact quarantine commit and polls the independently identified run', async () => {
  let runPath;
  const request = async (path, method) => {
    assert.equal(method, undefined);
    if (path.endsWith('/git/ref/heads/' + branch)) return { ref: 'refs/heads/' + branch, object: { sha: commit } };
    if (path.endsWith(workflow + '?ref=' + commit)) return content('candidate workflow');
    if (path.endsWith('dynamic-candidate.json?ref=' + commit)) return content(JSON.stringify(envelope));
    if (path.endsWith('/statuses?per_page=50')) return [{ context: 'alpha-v2/dynamic-browser',
      creator: { login: 'github-actions[bot]' }, state: 'success', description: 'Batch 002 position 1 passed',
      target_url: 'https://github.com/' + repo + '/actions/runs/17' }];
    runPath = path;
    return { id: 17, head_sha: commit, head_branch: branch, path: workflow,
      event: 'push', status: 'completed', conclusion: 'success', repository: { full_name: repo } };
  };
  const transport = dynamicGitHubTransport(request, approved);
  assert.deepEqual(await transport.submit(envelope), receipt);
  assert.equal((await transport.poll(receipt)).receipt.runId, 17);
  assert.equal(runPath, '/repos/' + repo + '/actions/runs/17');
});

test('refuses to write while the real workflow is absent', async () => {
  const request = async (path, method) => {
    assert.equal(method, undefined);
    if (path.endsWith('/git/ref/heads/' + branch)) return { ref: 'refs/heads/' + branch, object: { sha: commit } };
    assert.ok(path.endsWith(workflow + '?ref=' + commit));
    throw Error('workflow unavailable');
  };
  await assert.rejects(dynamicGitHubTransport(request, approved).submit(envelope), /workflow unavailable/);
});
