// Review-only pure SQL composer. Does not connect, sign, authorize or execute.
// Only used in disposable CI; live application requires the independently
// signed/published permit, fresh admission checks and explicit plan review.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const pins = Object.freeze({
  objects: 'd406d179f18be128a7a76489d6ea31306fa37a67cf181aeafd59d6872297c616',
  buckets: 'c7fa11b5dd2647ada35ce784a0828ca5cc62018f1ecb8c94967521483cd95bdf',
  catalog: 'be531807d2aa82e86935350fc74c4a6b0a0e28b742c8fd21360055f54cd08ff3',
});

function exactBytes(bytes, kind) {
  if (!(bytes instanceof Uint8Array) ||
      createHash('sha256').update(bytes).digest('hex') !== pins[kind]) {
    throw new Error('Pinned review bytes mismatch: ' + kind);
  }
  return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
}

function unwrap(bytes, kind) {
  const sql = exactBytes(bytes, kind);
  // Hash verification precedes removal of the two exact outer boundaries.
  // The original comments, whitespace and policy statements are preserved.
  if (!/^begin;$/m.test(sql) || !sql.endsWith('commit;\n') ||
      (sql.match(/^begin;$/gm) ?? []).length !== 1 ||
      (sql.match(/^commit;$/gm) ?? []).length !== 1) {
    throw new Error('Unexpected transaction boundaries: ' + kind);
  }
  return sql.replace(/^begin;\n/m, '').slice(0, -'commit;\n'.length);
}

function gate(catalog, phase) {
  const field = phase === 'pre' ? 'preMigrationReady' : 'postMigrationReady';
  return [
    'DO $mike_' + phase + '$',
    'DECLARE observed jsonb;',
    'BEGIN',
    '  SELECT readiness INTO STRICT observed FROM (',
    catalog,
    '  ) AS exact_catalog;',
    "  IF (observed->>'" + field + "') IS DISTINCT FROM 'true' THEN",
    "    RAISE EXCEPTION 'Exact Mike storage " + phase + " catalog gate refused';",
    '  END IF;',
    'END;',
    '$mike_' + phase + '$;',
  ].join('\n');
}

export function composeAtomicReview({ objects, buckets, catalog }) {
  const a = unwrap(objects, 'objects');
  const b = unwrap(buckets, 'buckets');
  const c = exactBytes(catalog, 'catalog');
  if (!c.endsWith(';\n')) throw new Error('Unexpected catalog terminator');
  const query = c.slice(0, -2);
  return [
    '-- REVIEW ONLY. No permission to apply this SQL live.',
    'BEGIN;',
    "SET LOCAL lock_timeout = '3s';",
    "SET LOCAL statement_timeout = '20s';",
    'LOCK TABLE storage.buckets, storage.objects IN ACCESS EXCLUSIVE MODE NOWAIT;',
    gate(query, 'pre'),
    a,
    b,
    gate(query, 'post'),
    'COMMIT;',
    '',
  ].join('\n');
}

export function readReviewInputs() {
  const read = name => readFileSync(new URL(name, import.meta.url));
  return {
    objects: read('./mike-fresh-baseline-storage.review.sql'),
    buckets: read('./mike-fresh-baseline-bucket.review.sql'),
    catalog: read('./mike-storage-migration-catalog.review.sql'),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length !== 3 || process.argv[2] !== '--fixture-plan') {
    throw new Error('Only --fixture-plan is supported. No database execution.');
  }
  process.stdout.write(composeAtomicReview(readReviewInputs()));
}
