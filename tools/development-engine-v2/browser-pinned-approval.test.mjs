import assert from 'node:assert/strict';
import test from 'node:test';
import {browserPinnedApproval} from './browser-pinned-approval.mjs';
test('browser rejects unregistered IDs without reading an approval file',async()=>{
  await assert.rejects(browserPinnedApproval('999999',process.cwd()),/not registered/);
});
test('browser rejects old allowlist IDs that are not registered in the new registry',async()=>{
  await assert.rejects(browserPinnedApproval('905',process.cwd()),/not registered/);
});
