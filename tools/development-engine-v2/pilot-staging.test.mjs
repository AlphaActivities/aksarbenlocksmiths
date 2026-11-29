import assert from 'node:assert/strict';
import test from 'node:test';
import { pilotStaging } from './trusted-runtime/pilot-staging-adapter.mjs';
import { pilotCandidateDigest } from './trusted-runtime/pilot-ci-adapter.mjs';

const source = 'a'.repeat(40);
const stagingBase = 'b'.repeat(40);
const files = {'src/admin/Settings.tsx': 'expected settings'};
const digest = await pilotCandidateDigest(files);
const receipt = {sha:source, stagingBase, files, digest, notificationsPassed:true,
  widths:[390,820,1440], verifiedPositions:[1,2,3,4,5,6,7,8,9]};

test('position ten refuses missing dependencies before making a GitHub request', async () => {
  const adapter = pilotStaging(async () => assert.fail('unexpected GitHub request'), {
    loadVerifiedBatch: async () => ({...receipt, verifiedPositions:[1,2]})
  });
  await assert.rejects(adapter.promote({client:'mike',sha:source}), /receipt rejected/);
});

test('staging must use the exact source file bytes that passed acceptance', async () => {
  const methods = [];
  const adapter = pilotStaging(async (_path, method) => {
    methods.push(method ?? 'GET');
    if (methods.length === 1) return {ref:'refs/heads/dev/v2-crm-navigation',object:{sha:source}};
    return {type:'file',encoding:'base64',content:Buffer.from('different source').toString('base64')};
  }, {loadVerifiedBatch: async () => receipt});
  await assert.rejects(adapter.promote({client:'mike',sha:source}), /source bytes/);
  assert.deepEqual(methods,['GET','GET']);
});

test('deployment receipt requires exact staging SHA and an Access-protected Worker', async () => {
  const outcome = {status:'success', stagingSha:stagingBase, worker:'aksarben-admin-review',
    version:'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',runId:33,accessRequired:true};
  const make = data => pilotStaging(null,{readWorkerDeployment:async()=>data});
  await assert.rejects(make({...outcome,accessRequired:false}).verify({sha:source,stagingSha:stagingBase}), /private staging/);
  assert.equal((await make(outcome).verify({sha:source,stagingSha:stagingBase})).verified,true);
});
