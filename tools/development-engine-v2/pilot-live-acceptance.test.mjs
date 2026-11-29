import assert from 'node:assert/strict';
import test from 'node:test';
import { pilotCandidateDigest, pilotGitHubAcceptance } from './trusted-runtime/pilot-ci-adapter.mjs';

const runId = 46287276099;
const receipt = {
  sha: '6b5297400ee9162ba2e8e542d68159771c9dd167',
  base: '00dfa1f09a8329a9866d802066fd3d36d59f9dea',
  digest: '0c48b07ed6c8ba6c77061f79758088c96a3055671bb79f2cdf3ead3e19b287ea'
};
const statusEvidence = [{
  context: 'alpha-v2/batch-001-browser',
  creator: { login: 'github-actions[bot]' },
  state: 'success',
  description: 'Batch 001 position 2 passed',
  target_url: 'https://github.com/AlphaActivities/aksarbenlocksmiths/actions/runs/' + runId
}];
const runEvidence = {
  status: 'completed', id: runId, head_sha: receipt.sha,
  head_branch: 'dev/development-engine-v2-results',
  path: '.github/workflows/alpha-v2-pilot-browser.yml',
  event: 'push', conclusion: 'success', repository: { full_name: 'AlphaActivities/aksarbenlocksmiths' }
};
const verify = (statuses, run) => pilotGitHubAcceptance(null, async path =>
  path.includes('/statuses?') ? statuses : run
).readCandidateAcceptance({ position: 2, receipt });

test('saved receipt can use the existing installation reader when public requests are rate limited', async t => {
  const publicFetch = t.mock.method(globalThis, 'fetch', async () =>
    new Response(null, { status: 403, headers: { 'x-ratelimit-remaining': '0' } }));
  const readCandidateAcceptance = pilotGitHubAcceptance(null).readCandidateAcceptance;
  assert.deepEqual(await readCandidateAcceptance({ position: 2, receipt }),
    { status: 'pending', reason: 'commit-status-endpoint-temporary' });
  assert.equal((await verify(statusEvidence, runEvidence)).runId, runId);
  assert.equal(publicFetch.mock.callCount(), 1);
});

test('distinguishes pending evidence from a rejected exact run and malformed responses', async () => {
  assert.deepEqual(await verify([], null), { status: 'pending', reason: 'matching-commit-status-missing' });
  assert.deepEqual(await verify(statusEvidence, null), { status: 'pending', reason: 'actions-endpoint-temporary' });
  assert.deepEqual(await verify(statusEvidence, { ...runEvidence, head_sha: receipt.base }),
    { status: 'failed', reason: 'actions-run-evidence-mismatch' });
  await assert.rejects(verify(statusEvidence, {}), /Invalid GitHub Actions evidence response/);
});

test('recovers the already published exact quarantine envelope without submitting again', async () => {
  const candidate = { 'src/admin/admin.css': '.c1-actions button { border: 1px solid currentColor; }' };
  const digest = await pilotCandidateDigest(candidate);
  const request = async (path, method) => {
    assert.equal(method, undefined);
    if (path.endsWith('/git/ref/heads/dev/development-engine-v2-results')) {
      return { ref: 'refs/heads/dev/development-engine-v2-results', object: { sha: receipt.sha } };
    }
    if (path.endsWith('/git/ref/heads/dev/v2-crm-navigation')) {
      return { ref: 'refs/heads/dev/v2-crm-navigation', object: { sha: receipt.base } };
    }
    assert.ok(path.endsWith('/qa/batch-001-candidate.json?ref=' + receipt.sha));
    const envelope = {
      kind: 'alpha-v2-batch-001-test', batchId: '001', client: 'mike',
      position: 3, base: receipt.base, digest, files: candidate
    };
    return { type: 'file', encoding: 'base64', sha: 'a'.repeat(40),
      content: Buffer.from(JSON.stringify(envelope)).toString('base64') };
  };
  assert.deepEqual(await pilotGitHubAcceptance(request).submitCandidate({
    position: 3, base: receipt.base, candidate, digest
  }), { sha: receipt.sha, base: receipt.base, digest });
});
