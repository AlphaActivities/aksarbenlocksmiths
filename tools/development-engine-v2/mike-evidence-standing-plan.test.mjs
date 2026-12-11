import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {verifyMikeStandingPlan} from './mike-evidence-standing-plan.mjs';

test('standing plan accepts both registered assignments and rejects tampering, revocation and lease mismatch', async () => {
  const keys = await crypto.subtle.generateKey('Ed25519', false, ['sign', 'verify']);
  const uuid = '12345678-1234-4321-1234-123456789abc';
  const grant = {
    kind: 'alpha-v2-mike-staging-evidence-v1', client: 'mike', repository: 'AlphaActivities/aksarbenlocksmiths',
    branch: 'preview/cloudflare', productionAllowed: false, customerDataAccess: false, additionalSpendCents: 0,
    grantId: uuid, validFrom: 10, expiresAt: 20,
    plans: ['8019','8020'].map(assignmentId => ({assignmentId,
      before: {commit: 'a'.repeat(40), ...(assignmentId === '8019' ? {version: uuid} : {predecessorAssignmentId: '8019'})}, candidateSha: 'b'.repeat(40), browserRunId: 10}))
  };
  const bytes = Buffer.from(JSON.stringify(grant));
  const signature = new Uint8Array(await crypto.subtle.sign('Ed25519', keys.privateKey, bytes));
  const signerCommit = 'd'.repeat(40);
  const inputs = {manifestBytes: bytes, signature, publicKey: keys.publicKey, signerCommit,
    readRevocations: async () => [], now: 15,
    readVerifiedPredecessor: async ({assignmentId, signerCommit, expectedCommit}) =>
      ({verified: true, assignmentId, signerCommit, commit: expectedCommit, version: uuid})};
  for (const plan of grant.plans) {
    const manifestDigest = createHash('sha256').update(JSON.stringify([grant.grantId, plan])).digest('hex');
    const registration = {assignmentId: plan.assignmentId, manifestDigest, lease: uuid, signerCommit};
    const result = await verifyMikeStandingPlan({...inputs, registration});
    assert.equal(result.assignmentId, plan.assignmentId);
    assert.equal(result.candidateSha, plan.candidateSha);
    assert.equal(result.before.version, uuid);
    if (plan.assignmentId === '8020') {
      await assert.rejects(verifyMikeStandingPlan({...inputs, registration,
        readVerifiedPredecessor: async () => null}), /predecessor receipt differs/);
      await assert.rejects(verifyMikeStandingPlan({...inputs, registration,
        readVerifiedPredecessor: async args => ({
          verified: true, assignmentId: args.assignmentId, signerCommit: 'e'.repeat(40),
          commit: args.expectedCommit, version: uuid
        })}), /predecessor receipt differs/);
    }
    await assert.rejects(verifyMikeStandingPlan({...inputs, registration,
      manifestBytes: Buffer.from(JSON.stringify({...grant, productionAllowed: true}))}), /signature invalid/);
    await assert.rejects(verifyMikeStandingPlan({...inputs, registration,
      readRevocations: async () => [uuid]}), /revoked/);
    await assert.rejects(verifyMikeStandingPlan({...inputs, registration: {...registration, lease: null}}), /registration differs/);
    await assert.rejects(verifyMikeStandingPlan({...inputs, registration, now: 20}), /scope invalid/);
  }
});

test('staging promotion reconciles an ambiguous write and replays the original receipt', async () => {
  const {makeMikeStagingPromotion} = await import('./mike-evidence-staging-promotion.mjs');
  let saved;
  let writes = 0;
  const plan = {assignmentId: '8020', manifestDigest: 'c'.repeat(64), client: 'mike',
    productionAllowed: false, customerDataAccess: false, additionalSpendCents: 0,
    before: {commit: 'a'.repeat(40), version: '12345678-1234-4321-1234-123456789abc'},
    candidateSha: 'b'.repeat(40), browserRunId: 10};
  const promote = makeMikeStagingPromotion({
    readAcceptedCandidate: async x => ({verified: true, candidateSha: x.candidateSha, baseCommit: x.expectedBase, runId: x.runId}),
    readPromotion: async () => saved,
    promoteIfCurrent: async x => {
      assert.equal(x.branch, 'preview/cloudflare');
      writes++;
      saved = {operationKey: x.operationKey, baseCommit: x.expectedBase, candidateSha: x.candidateSha, commit: 'd'.repeat(40)};
      throw Error('response lost');
    },
    readDeployment: async ({commit}) => ({verified: true, commit,
      version: '22345678-1234-4321-1234-123456789abc', stagingRunId: 11})
  });
  const result = await promote(plan);
  assert.deepEqual(await promote(plan), result);
  assert.equal(writes, 1);
  await assert.rejects(promote({...plan, productionAllowed: true}), /scope denied/);
  await assert.rejects(promote({...plan, candidateSha: 'e'.repeat(40)}), /receipt differs/);
});

test('signer provider blocks stale registrations before fetch and rejects an unpinned key', async () => {
  const {makeMikeSignedPlanLoader} = await import('./mike-evidence-signer-provider.mjs');
  const signerCommit = 'd'.repeat(40);
  const registration = {assignmentId: '8020', manifestDigest: 'c'.repeat(64),
    lease: '12345678-1234-4321-1234-123456789abc', signerCommit};
  const load = makeMikeSignedPlanLoader({
    signerCommit,
    registerSql: async () => [{registration}],
    fetcher: async (url, options) => {
      assert.equal(url, 'https://raw.githubusercontent.com/AlphaActivities/alpha-v2-independent-signer/' +
        signerCommit + '/policies/mike-staging-evidence-v1.signed.json');
      assert.equal(options.redirect, 'manual');
      return Response.json({publicKeySpki: 'YQ=='});
    }
  });
  await assert.rejects(load({...registration, assignmentId: '8019'}), /registration was not verified/);
  await assert.rejects(load(registration), /signer key mismatch/);
});

test('predecessor combines a same grant database receipt with its exact private deployment', async () => {
  const {makeMikeVerifiedPredecessor} = await import('./mike-evidence-predecessor.mjs');
  const signerCommit = 'd'.repeat(40), expectedCommit = 'b'.repeat(40);
  const visualEvidenceDigest = 'c'.repeat(64), version = '12345678-1234-4321-1234-123456789abc';
  const receiptKey = 'alpha-v2/private-evidence/8019/receipt.json';
  let valid = true;
  const get = makeMikeVerifiedPredecessor({
    registerSql: async (_query, signer) => {
      assert.equal(signer, signerCommit);
      return [{predecessor: {receiptKey, visualEvidenceDigest}}];
    },
    predecessorStorage: {get: async key => {
      assert.equal(key, receiptKey);
      return {json: async () => ({assignmentId: '8019', verified: true, visualEvidenceDigest,
        after: {commit: expectedCommit, version}})};
    }},
    readDeployment: async () => ({receipt: {state: 'verified', sha: expectedCommit, version: valid ? version : 'wrong'}})
  });
  assert.equal((await get({assignmentId: '8019', signerCommit, expectedCommit})).version, version);
  valid = false;
  assert.equal(await get({assignmentId: '8019', signerCommit, expectedCommit}), null);
});
