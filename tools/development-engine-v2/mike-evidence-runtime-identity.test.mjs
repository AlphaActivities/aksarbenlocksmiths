import test from 'node:test';
import assert from 'node:assert/strict';
import {runRegisteredMikeEvidence} from './mike-evidence-runtime.mjs';

const manifestDigest = 'a'.repeat(64);
const lease = '12345678-1234-1234-1234-123456789abc';
const event = {instanceId: 'alpha-v2-8019-'+manifestDigest, payload:{assignmentId:'8019',manifestDigest,lease}};
const env = {ALPHA_V2_MIKE_EVIDENCE_ENABLED:'1'};
const ports = new Proxy({}, {get(){throw Error('Unexpected port access');}});
test('disabled runtime fails closed', async()=>{
  await assert.rejects(runRegisteredMikeEvidence({event,env:{},ports}), /execution disabled/);
});
test('wrong deterministic instance fails before port access', async()=>{
  await assert.rejects(runRegisteredMikeEvidence({event:{...event,instanceId:'wrong'},env,ports}), /identity differs/);
});
test('malformed lease fails before port access', async()=>{
  await assert.rejects(runRegisteredMikeEvidence({event:{...event,payload:{...event.payload,lease:'invalid'}},env,ports}), /identity differs/);
});
test('production authorization is rejected before storage access', async()=>{
  await assert.rejects(runRegisteredMikeEvidence({event,env,ports:{loadAuthorizedPlan:async()=>({...event.payload,client:'mike',productionAllowed:true,customerDataAccess:false,additionalSpendCents:0})}}), /plan does not match/);
});

import './mike-evidence-hyperdrive.test.mjs';
