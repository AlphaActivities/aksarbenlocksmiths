import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { publishPilotCandidate } from './trusted-runtime/pilot-publisher.mjs';

const base = 'a'.repeat(40), sha = 'b'.repeat(40), oldTree = 'c'.repeat(40), newTree = 'd'.repeat(40);
const candidate = { 'src/admin/Settings.tsx': 'verified candidate' };
const digest = createHash('sha256').update(JSON.stringify(Object.entries(candidate))).digest('hex');
const input = { mode: 'development', base, candidate, acceptance: { base, digest, passed: true } };

function fixture(outcome) {
  let head = base;
  const writes = [];
  const request = async (path, method = 'GET', body) => {
    assert.match(path, /^\/repos\/AlphaActivities\/aksarbenlocksmiths\//);
    if (method === 'GET' && path.includes('/git/ref/')) return { ref: 'refs/heads/dev/v2-crm-navigation', object: { sha: head } };
    if (method === 'GET') return { sha: base, tree: { sha: oldTree } };
    writes.push({ path, method, body });
    if (path.endsWith('/trees')) return { sha: newTree };
    if (path.endsWith('/commits')) return { sha, tree: { sha: newTree }, parents: [{ sha: base }] };
    assert.equal(path.split('/git/refs/')[1], 'heads/dev/v2-crm-navigation');
    assert.deepEqual(body, { sha, force: false });
    if (outcome !== 'not-written') head = sha;
    if (outcome) throw Error('lost acknowledgement');
  };
  return { request, writes };
}

test('rejects failed acceptance and protected paths before GitHub writes', async () => {
  const api = fixture();
  await assert.rejects(publishPilotCandidate(api.request, { ...input, acceptance: { ...input.acceptance, passed: false } }), /evidence/);
  await assert.rejects(publishPilotCandidate(api.request, { ...input, candidate: { '.github/workflows/deploy.yml': 'bad' } }), /outside/);
  assert.equal(api.writes.length, 0);
});

test('publishes one non-force ref update and reconciles a lost acknowledgement', async () => {
  for (const outcome of [null, 'written']) {
    const api = fixture(outcome);
    assert.deepEqual(await publishPilotCandidate(api.request, input), { sha, tree: newTree, reconciled: !!outcome });
    assert.equal(api.writes.filter(x => x.method === 'PATCH').length, 1);
  }
});

test('stops with no retry when remote evidence cannot confirm the ref update', async () => {
  const api = fixture('not-written');
  await assert.rejects(publishPilotCandidate(api.request, input), /uncertain/);
  assert.equal(api.writes.filter(x => x.method === 'PATCH').length, 1);
});
