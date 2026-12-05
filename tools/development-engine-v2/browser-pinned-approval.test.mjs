import assert from 'node:assert/strict';
import test from 'node:test';
import {browserPinnedApproval} from './browser-pinned-approval.mjs';
test('browser rejects unknown IDs when verification key is absent',async()=>{
  await assert.rejects(browserPinnedApproval('999999',process.cwd()),/Independent approval key not configured/);
});
test('browser rejects old allowlist IDs without trusted verification key',async()=>{
  await assert.rejects(browserPinnedApproval('905',process.cwd()),/Independent approval key not configured/);
});
