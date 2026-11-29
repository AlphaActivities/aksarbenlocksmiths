import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { inspectNavigationQueue } from './trusted-runtime/navigation-queue.mjs';

const candidate = { client: 'mike', sha: 'f'.repeat(40) };

test('only a queue request bound to the exact candidate reaches GitHub QA', async () => {
  const result = await inspectNavigationQueue(candidate, {
    async queueStatus(id) {
      assert.equal(id, createHash('sha256').update('crm-navigation-acceptance:v1:mike:' + candidate.sha).digest('hex'));
      return { client: 'mike', status: 'running' };
    },
    github: { async qa(details) {
      assert.deepEqual(details, candidate);
      return { status: 'pending' };
    } }
  });
  assert.equal(result.status, 'pending');
});

test('an unsubmitted, exhausted or already verified request needs no GitHub call', async () => {
  for (const [row, status] of [
    [undefined, 'unsubmitted'],
    [{ client: 'mike', status: 'failed' }, 'exhausted'],
    [{ client: 'mike', status: 'verified', result_sha: candidate.sha }, 'previously_verified']
  ]) assert.equal((await inspectNavigationQueue(candidate, { queueStatus: async () => row })).status, status);
});

test('a different queue client, result SHA or excluded client fails closed', async () => {
  await assert.rejects(inspectNavigationQueue(candidate, {
    queueStatus: async () => ({ client: 'darcy', status: 'queued' })
  }), /client mismatch/);
  await assert.rejects(inspectNavigationQueue(candidate, {
    queueStatus: async () => ({ client: 'mike', status: 'verified', result_sha: '0'.repeat(40) })
  }), /commit mismatch/);
  await assert.rejects(inspectNavigationQueue({ ...candidate, client: 'missy' }, {}), /outside/);
});
