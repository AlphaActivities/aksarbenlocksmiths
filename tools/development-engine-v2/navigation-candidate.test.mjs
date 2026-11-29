import assert from 'node:assert/strict';
import test from 'node:test';
import { checkNavigationDiff, verifyNavigationCandidate } from './navigation-candidate.mjs';

const path = 'src/admin/Entrance.tsx';
const hash = 'f'.repeat(40);
const raw = (file = path, mode = '100644', status = 'M') =>
  `:100644 ${mode} ${hash} ${hash} ${status}\0${file}\0`;

test('navigation scope accepts a regular modified file', () => {
  assert.deepEqual(checkNavigationDiff([path], raw(), 'patch'), [path]);
});

test('navigation scope rejects workflow edits, symlinks and deletions', () => {
  for (const changes of [
    raw() + raw('.github/workflows/cloudflare-staging.yml'),
    raw(path, '120000'),
    raw(path, '000000', 'D')
  ]) assert.throws(() => checkNavigationDiff([path], changes, 'patch'), /outside the navigation scope/);
});

test('navigation scope rejects malformed, empty and oversized changes', () => {
  assert.throws(() => checkNavigationDiff([path], 'missing delimiter', 'patch'), /Malformed/);
  assert.throws(() => checkNavigationDiff([path], '', ''), /empty/);
  assert.throws(() => checkNavigationDiff([path], raw(), 'x'.repeat(24 * 1024 + 1)), /exceeds/);
});

test('the candidate gate refuses Missy and stale base commits before touching the filesystem', () => {
  for (const client of ['missy', 'mike', 'constructor']) {
    assert.throws(() => verifyNavigationCandidate({
      client, repository: 'AlphaActivities/aksarbenlocksmiths', base: '0'.repeat(40), candidate: hash
    }, '/unavailable'), /outside the approved repository or base/);
  }
});
