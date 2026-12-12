import test from 'node:test';
import assert from 'node:assert/strict';
import {makeMikeAuthorizedRegistrar} from './mike-evidence-auto-register.mjs';
import {runRegisteredMikeEvidence} from './mike-evidence-runtime.mjs';

const manifestDigest='d'.repeat(64), assignmentId='8019';
const signerCommit='e'.repeat(40);
const instanceId=`alpha-v2-${assignmentId}-${manifestDigest}`;
const input={assignmentId,manifestDigest,instanceId};
const lease='12345678-1234-1234-1234-123456789abc';
const before={commit:'a'.repeat(40),version:'ee0c7a36-8566-4792-ae57-e39c22333bb9'};
const scope={assignmentId,manifestDigest,signerCommit,before,client:'mike',
  productionAllowed:false,customerDataAccess:false,additionalSpendCents:0};
const calls=[];
const ordered=(overrides={})=>makeMikeAuthorizedRegistrar({
  loadSignedIntent:async p=>{calls.push('signature');assert.deepEqual(p,{assignmentId,manifestDigest});return scope;},
  readDeployment:async b=>{calls.push('baseline');assert.deepEqual(b,before);return {receipt:{state:'verified',sha:before.commit,version:before.version}};},
  registerSql:async (q,...a)=>{calls.push('restricted register');assert.match(q.join(''),/command_center_register_mike_evidence/);assert.deepEqual(a,[assignmentId,manifestDigest,signerCommit]);return [{registration:{assignmentId,manifestDigest,instanceId,lease}}];},
  ...overrides
});

test('authorized exact baseline uses the narrow registrar after the signature check',async()=>{
  calls.length=0;
  const register=ordered();
  assert.equal(await register(input),lease);
  assert.deepEqual(calls,['signature','baseline','restricted register']);
});

test('invalid id, failed signed approval, or stale preview cannot write',async()=>{
  let writes=0;
  const sql=async()=>{writes++;};
  await assert.rejects(ordered({registerSql:sql})({...input,instanceId:'wrong'}),/identity differs/);
  await assert.rejects(ordered({loadSignedIntent:async()=>{throw Error('grant revoked');},registerSql:sql})(input),/grant revoked/);
  await assert.rejects(ordered({loadSignedIntent:async()=>({...scope,productionAllowed:true}),registerSql:sql})(input),/denied/);
  await assert.rejects(ordered({readDeployment:async()=>({receipt:{state:'verified',sha:before.commit,version:'stale'}}),registerSql:sql})(input),/baseline differs/);
  assert.equal(writes,0);
});

test('returned lease or deterministic registration mismatch is not accepted',async()=>{
  await assert.rejects(ordered({registerSql:async()=>[{registration:{...input,instanceId:'different',lease}}]})(input),/registration was not confirmed/);
  await assert.rejects(ordered({registerSql:async()=>[{registration:{...input,lease:'invalid'}}]})(input),/registration was not confirmed/);
});

test('lease-less kickoff checkpoints registration before loading the registered plan',async()=>{
  const log=[];
  const event={instanceId,payload:{assignmentId,manifestDigest}};
  const env={ALPHA_V2_MIKE_EVIDENCE_ENABLED:'1'};
  const ports={
    registerAuthorizedIntent:async x=>{assert.deepEqual(x,input);log.push('register');return lease;},
    loadAuthorizedPlan:async x=>{assert.deepEqual(x,{assignmentId,manifestDigest,lease});log.push('load');throw Error('stop before touching storage');}
  };
  const step={do:async (label,opts,run)=>{assert.match(label,/verify and register signed intent/);assert.deepEqual(opts.retries,{limit:0,delay:'1 second'});assert.equal(opts.timeout,'30 seconds');return run();}};
  await assert.rejects(runRegisteredMikeEvidence({event,step,env,ports}),/stop before touching storage/);
  assert.deepEqual(log,['register','load']);
  log.length=0;
  await assert.rejects(runRegisteredMikeEvidence({event:{...event,payload:{...event.payload,signerCommit}},step,env,ports}),/registration is unavailable/);
  assert.deepEqual(log,[]);
});
