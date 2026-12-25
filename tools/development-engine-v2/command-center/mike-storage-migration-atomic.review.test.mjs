import { test } from 'node:test';
import assert from 'node:assert/strict';
import { composeAtomicReview, readReviewInputs } from './mike-storage-migration-atomic.review.mjs';

test('exact source bytes yield deterministic one-transaction plan', () => {
  const inputs = readReviewInputs();
  const sql = composeAtomicReview(inputs);
  assert.equal(sql, composeAtomicReview(inputs));
  assert.equal((sql.match(/^BEGIN;$/gm) ?? []).length, 1);
  assert.equal((sql.match(/^COMMIT;$/gm) ?? []).length, 1);
  for (const kind of ['objects', 'buckets']) {
    const exact = inputs[kind].toString('utf8').replace(/^begin;\n/m, '').replace(/commit;\n$/, '');
    assert.ok(sql.includes(exact), kind);
  }
  const positions = [
    'LOCK TABLE storage.buckets, storage.objects',
    "observed->>'preMigrationReady'",
    'create policy alpha_v2_mike_fresh_baseline_read',
    'create policy alpha_v2_mike_fresh_baseline_create',
    'create policy alpha_v2_mike_private_bucket_read',
    "observed->>'postMigrationReady'",
    'COMMIT;',
  ].map(s => sql.indexOf(s));
  assert.ok(positions.every((v, i) => v >= 0 && (i === 0 || v > positions[i-1])));
  assert.ok(sql.includes('NOWAIT;'));
  assert.equal((sql.match(/CREATE POLICY/gi) ?? []).length, 3);
  assert.doesNotMatch(sql, /^(DROP|ALTER|GRANT|REVOKE|INSERT|UPDATE|DELETE|TRUNCATE)\b/im);
});

for (const kind of ['objects', 'buckets', 'catalog']) {
  test('rejects even one appended/tampered byte in ' + kind, () => {
    const inputs = readReviewInputs();
    assert.throws(() => composeAtomicReview({ ...inputs, [kind]: Buffer.concat([inputs[kind], Buffer.from(' ')]) }), /Pinned review bytes mismatch/);
  });
}
test('rejects swapped inputs and missing bytes', () => {
  const inputs = readReviewInputs();
  assert.throws(() => composeAtomicReview({ ...inputs, objects: inputs.buckets }), /Pinned review bytes mismatch/);
  assert.throws(() => composeAtomicReview({ ...inputs, catalog: null }), /Pinned review bytes mismatch/);
});
