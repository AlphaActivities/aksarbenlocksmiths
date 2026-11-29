import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runPilot } from './batch-001-runner.mjs';

const manifest = JSON.parse(readFileSync(new URL('./requests/batch-001.json', import.meta.url)));
const sha = 'a'.repeat(40);
const unused = async () => assert.fail('unexpected execution port');
const ports = {
  readDevelopment: async () => ({ sha, files: {} }),
  verify: async () => ({ sha, passed: true, evidence: 'test fixture' }),
  propose: unused, testCandidate: unused, publishDevelopment: unused,
  readVerifiedAcceptance: unused, deployStaging: unused
};
const claim = { batchId: '001', client: 'mike', position: 1, lease: 'attempt-1' };

test('missing runtime ports leave Batch 001 unclaimed', async () => {
  await assert.rejects(runPilot({ manifest, queue: { claim: unused }, ports: {} }), /before claiming/);
});

test('a lost completion acknowledgement is never retried or overwritten', async () => {
  let writes = 0;
  const queue = {
    claim: async () => claim,
    async finish(_claim, result) {
      writes++;
      assert.equal(result.status, 'verified');
      throw Error('acknowledgement lost');
    }
  };
  await assert.rejects(runPilot({ manifest, queue, ports }), /acknowledgement lost/);
  assert.equal(writes, 1);
});

test('a failed verification records one blocked completion', async () => {
  const completions = [];
  const queue = { claim: async () => claim, finish: async (_claim, result) => completions.push(result) };
  const result = await runPilot({ manifest, queue, ports: { ...ports, verify: async () => ({ passed: false }) } });
  assert.deepEqual(result, { status: 'blocked', position: 1 });
  assert.deepEqual(completions.map(value => value.status), ['blocked']);
});
