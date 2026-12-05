import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { resolveDynamicApproval, assertExactApproval } from './dynamic-approval-registry.mjs';

const manifest = JSON.parse(readFileSync(new URL('../requests/batch-902-approval.json', import.meta.url)));
const commit = 'a'.repeat(40);
const readers = {
  readRegisteredCommit: async id => id === manifest.batchId ? commit : null,
  readPinnedApproval: async (request) => {
    assert.deepEqual(request, { commit, path: 'tools/development-engine-v2/requests/batch-902-approval.json' });
    return { commit, manifest };
  }
};

test('resolves only the exact independently registered immutable revision', async () => {
  assert.deepEqual(await resolveDynamicApproval({ ...manifest }, readers), { commit, manifest });
});

test('refuses unregistered IDs, mutable refs, wrong revision and submitted authority fields', async () => {
  await assert.rejects(resolveDynamicApproval({ ...manifest, batchId: '999' }, readers), /not registered/);
  await assert.rejects(resolveDynamicApproval(manifest, {
    ...readers, readRegisteredCommit: async () => 'main'
  }), /not registered/);
  await assert.rejects(resolveDynamicApproval(manifest, {
    ...readers, readPinnedApproval: async () => ({ commit: 'b'.repeat(40), manifest })
  }), /revision mismatch/);
  await assert.rejects(resolveDynamicApproval({ ...manifest, commit }, readers), /differs from approval/);
});

test('verifies exact approval for all 300 sequential positions and rejects a changed last position', async () => {
  const batch = { ...manifest, tasks: Array.from({ length: 300 }, (_, i) => ({
    ...manifest.tasks[0], position: i + 1, dependsOn: i === 0 ? [] : [i]
  })) };
  const sources = { ...readers, readPinnedApproval: async () => ({ commit, manifest: batch }) };
  assert.equal((await resolveDynamicApproval(batch, sources)).manifest.tasks.length, 300);
  const altered = structuredClone(batch);
  altered.tasks[299].acceptance += ' changed';
  await assert.rejects(resolveDynamicApproval(altered, sources), /Unapproved task/);
});


test('live registered intake requires exact canonical approval, rejecting extra and reordered authority', () => {
  assert.deepEqual(assertExactApproval(structuredClone(manifest), manifest), assertExactApproval(manifest, manifest));
  assert.throws(() => assertExactApproval({...manifest, injectedAuthority: true}, manifest), /differs from approval/);
  const changed = structuredClone(manifest);
  changed.tasks[0].objective += ' unauthorized';
  assert.throws(() => assertExactApproval(changed,manifest));
});
