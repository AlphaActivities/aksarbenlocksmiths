import test from 'node:test';
import assert from 'node:assert/strict';
import {makeMikeEvidenceWorkerExport} from './mike-evidence-worker-export.mjs';
class Entry { constructor(env) { this.env=env; } }
test('disabled export never opens providers', async () => {
  let calls=0;
  const Worker=makeMikeEvidenceWorkerExport(Entry, async()=>{calls++; throw Error('unexpected');});
  for(const env of [{},{ALPHA_V2_MIKE_EVIDENCE_ENABLED:'0'}]) {
    await assert.rejects(new Worker(env).run({},{}), /execution disabled/);
  }
  assert.equal(calls,0);
});
test('enabled export propagates provider failure without running workflow', async()=>{
  const Worker=makeMikeEvidenceWorkerExport(Entry,async()=>{throw Error('provider unavailable');});
  await assert.rejects(new Worker({ALPHA_V2_MIKE_EVIDENCE_ENABLED:'1'}).run({},{}), /provider unavailable/);
});
test('invalid dependencies rejected',()=>{
  assert.throws(()=>makeMikeEvidenceWorkerExport(Entry,null),TypeError);
  assert.throws(()=>makeMikeEvidenceWorkerExport(null,()=>{}),TypeError);
});
