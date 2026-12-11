import test from 'node:test';
import assert from 'node:assert/strict';
import {composeMikeEvidencePorts} from './mike-evidence-compose.mjs';
test('disabled composition never accesses providers', () => {
  const providers = new Proxy({}, {get(){throw Error('unexpected provider access')}});
  assert.throws(() => composeMikeEvidencePorts({}, providers), /execution disabled/);
});
test('enabled composition rejects missing providers', () => {
  assert.throws(() => composeMikeEvidencePorts({ALPHA_V2_MIKE_EVIDENCE_ENABLED:'1'}, {}), /providers unavailable/);
});
test('composition rejects shared database capabilities', () => {
  const env = {ALPHA_V2_MIKE_EVIDENCE_ENABLED:'1', MIKE_EVIDENCE_REGISTRAR_DB:{connectionString:'same'}, MIKE_EVIDENCE_FINISHER_DB:{connectionString:'same'}};
  const fn = () => {};
  assert.throws(() => composeMikeEvidencePorts(env,{postgres:fn,createClient:fn,authorizeEvidence:fn,browser:{newContext:fn}}), /Separate Mike evidence connections required/);
});
