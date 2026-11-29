import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runDurablePilot } from './trusted-runtime/pilot-durable.mjs';

const manifest = JSON.parse(readFileSync(new URL('./requests/batch-001.json', import.meta.url)));
const base = 'a'.repeat(40);
const qaSha = 'b'.repeat(40);
const published = 'c'.repeat(40);
const path = 'src/admin/Settings.tsx';

function fixture(mode = 'pass') {
  const calls = [];
  const steps = new Map();
  const step = {
    async do(name, options, fn) {
      assert.equal(options.retries.limit, 0);
      if (!steps.has(name)) steps.set(name, await fn());
      return steps.get(name);
    },
    async sleep(name, delay) { calls.push(['wait', name, delay]); }
  };
  let polls = 0;
  const ports = {
    readDevelopment: async () => ({ sha: base, files: { [path]: 'original' } }),
    propose: async () => ({ base, edits: [{ path, before: 'original', after: 'candidate' }] }),
    submitCandidate: async ({ digest }) => ({ sha: qaSha, base, digest }),
    async readCandidateAcceptance({ position, receipt }) {
      if (polls++ === 0 || mode === 'pending') return { status: 'pending' };
      return { ...receipt, status: mode === 'failed' ? 'failed' : 'passed', position, runId: 21,
        widths: [390, 820, 1440], notificationsPassed: true, evidence: 'fixture' };
    },
    async publishDevelopment(input) {
      assert.equal(input.acceptance.runId, 21);
      calls.push(['publish']);
      if (mode === 'uncertain') throw Error('uncertain write');
      return { sha: published };
    },
    verify: async input => ({ ...input, passed: true, evidence: 'fixture' }),
    readVerifiedAcceptance: async () => assert.fail('unexpected staging evidence'),
    promoteStaging: async () => assert.fail('unexpected staging write'),
    readStagingDeployment: async () => assert.fail('unexpected staging read')
  };
  const queue = {
    async claimExpected(position) {
      calls.push(['claim', position]);
      return position === 2 ? { batchId: '001', client: 'mike', position, lease: 'attempt-1' } : null;
    },
    async finish(claim, result) { calls.push(['finish', claim.position, result.status]); }
  };
  return { calls, step, ports, queue, manifest, firstPosition: 2 };
}

test('durable steps wait for an exact acceptance receipt before publishing and completing', async () => {
  const state = fixture();
  assert.deepEqual(await runDurablePilot(state), { status: 'idle', position: 3 });
  assert.deepEqual(state.calls.map(([type]) => type), ['claim', 'wait', 'wait', 'wait', 'publish', 'finish', 'wait', 'claim']);
  assert.deepEqual(state.calls[1], ['wait', 'Batch 001 position 2: yield before isolated candidate submission', '65 seconds']);
  assert.deepEqual(state.calls[3], ['wait', 'Batch 001 position 2: yield before development publication', '65 seconds']);
  assert.deepEqual(state.calls[6], ['wait', 'Batch 001 position 3: start next assignment', '65 seconds']);
});

test('failed and timed-out acceptance leave publishing and downstream claims untouched', async () => {
  for (const mode of ['failed', 'pending']) {
    const state = fixture(mode);
    await assert.rejects(runDurablePilot(state), /acceptance/);
    assert.deepEqual(state.calls.filter(([type]) => type !== 'wait'), [['claim', 2]]);
  }
});

test('uncertain publication does not write completion or claim the dependent assignment', async () => {
  const state = fixture('uncertain');
  await assert.rejects(runDurablePilot(state), /uncertain write/);
  assert.deepEqual(state.calls.filter(([type]) => type !== 'wait'), [['claim', 2], ['publish']]);
});

test('position one and missing adapters are rejected before any database claim', async () => {
  for (const update of [{ firstPosition: 1 }, { ports: {} }]) {
    const state = fixture();
    await assert.rejects(runDurablePilot({ ...state, ...update }), /Incomplete/);
    assert.deepEqual(state.calls, []);
  }
});

test('staging persists one promotion result, then polls the exact deployment SHA', async () => {
  const state = fixture();
  state.firstPosition = 10;
  state.queue.claimExpected = async position => ({ batchId:'001',client:'mike',position,lease:'attempt-1' });
  state.ports.readVerifiedAcceptance = async () => ({sha:base,passed:true,widths:[390,820,1440],notificationsPassed:true});
  let polls = 0;
  state.ports.promoteStaging = async () => { state.calls.push(['promote']); return {sha:base,stagingSha:published}; };
  state.ports.readStagingDeployment = async receipt => {
    assert.deepEqual(receipt, { sha:base, stagingSha:published });
    return polls++ === 0 ? {status:'pending'} : { ...receipt,verified:true,runId:32,version:'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee' };
  };
  assert.deepEqual(await runDurablePilot(state), {status:'verified',through:10});
  assert.deepEqual(state.calls.map(([type])=>type), ['wait','promote','wait','finish']);
});


test('reuses the exact position 2 receipt without submitting the same candidate again', async () => {
  const state = fixture();
  const { createHash } = await import('node:crypto');
  const candidate = {[path]:'candidate'};
  const digest = createHash('sha256').update(JSON.stringify(Object.entries(candidate))).digest('hex');
  state.ports.reusePositionTwo = async () => ({candidate,receipt:{base,sha:qaSha,digest}});
  state.ports.submitCandidate = async () => assert.fail('duplicate candidate submission');
  state.ports.propose = async () => assert.fail('duplicate candidate generation');
  assert.deepEqual(await runDurablePilot(state), {status:'idle', position:3});
});
