import test from 'node:test';
import assert from 'node:assert/strict';
import { makeMikeDeploymentBridge } from './mike-evidence-deployment-bridge.mjs';

const commit = 'a'.repeat(40);
const version = 'test-version';
function fixture() {
  let active = version;
  const bridge = makeMikeDeploymentBridge({
    readVerifiedDeployment: async () => ({ verified: true, commit, version: active }),
    openVersionAssets: async () => ({ commit, version, readAsset: async path => path })
  });
  return { bridge, drift: () => { active = 'other-version'; } };
}
test('supports both deployment lookup contracts', async () => {
  const { bridge } = fixture();
  for (const result of [await bridge(commit, version), await bridge({ commit, version })]) {
    assert.deepEqual(result.receipt, { state: 'verified', sha: commit, version });
    assert.equal(await result.readAsset('/index.html'), '/index.html');
  }
});
test('rejects missing identity and mismatched deployment', async () => {
  const { bridge } = fixture();
  await assert.rejects(bridge(commit), /Exact deployment identity/);
  await assert.rejects(bridge(commit, 'wrong'), /identity mismatch/);
});
test('rejects drift after initial verification', async () => {
  const { bridge, drift } = fixture();
  const result = await bridge(commit, version);
  drift();
  await assert.rejects(result.readAsset('/index.html'), /identity mismatch/);
});
test('rejects unbound assets', async () => {
  const bridge = makeMikeDeploymentBridge({
    readVerifiedDeployment: async () => ({ verified: true, commit, version }),
    openVersionAssets: async () => ({ commit, version: 'wrong', readAsset: async () => '' })
  });
  await assert.rejects(bridge(commit, version), /Version-bound/);
});
