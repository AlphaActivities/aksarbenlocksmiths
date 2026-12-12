import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {verifyMikeStandingIntent, verifyMikeStandingPlan} from './mike-evidence-standing-plan.mjs';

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
    const intent = {assignmentId: plan.assignmentId, manifestDigest, signerCommit};
    const unregistered = await verifyMikeStandingIntent({...inputs, intent});
    assert.equal(unregistered.assignmentId, plan.assignmentId);
    assert.equal(Object.hasOwn(unregistered, 'lease'), false);
    await assert.rejects(verifyMikeStandingIntent({...inputs, intent,
      readRevocations: async () => [uuid]}), /revoked/);
    if (plan.assignmentId === '8020') {
      await assert.rejects(verifyMikeStandingIntent({...inputs, intent,
        readVerifiedPredecessor: async () => null}), /predecessor receipt differs/);
    }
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

test('GitHub adapter promotes exact reviewed child only, without force, and recovers readback', async () => {
  const {makeMikeGitHubPromotion} = await import('./mike-evidence-github-promotion.mjs');
  const base = 'a'.repeat(40), candidate = 'b'.repeat(40);
  const ref = 'refs/heads/preview/cloudflare';
  let current = base, writes = 0;
  const api = makeMikeGitHubPromotion({
    verifyPrivateStagingGuards: async () => true,
    request: async (path, update) => {
      if (update) {
        assert.match(path, /\/git\/refs\/heads\/preview\/cloudflare$/);
        assert.deepEqual(update, {method: 'PATCH', body: {sha: candidate, force: false}});
        writes++;
        current = candidate;
        return {ref, object: {sha: current}};
      }
      if (path.endsWith('/commits/' + candidate)) {
        return {sha: candidate, parents: [{sha: base}], files: [{filename: 'src/admin/admin.css', status: 'modified'}]};
      }
      return {ref, object: {sha: current}};
    }
  });
  const scope = {repository: 'AlphaActivities/aksarbenlocksmiths', branch: 'preview/cloudflare',
    operationKey: '8019:' + 'c'.repeat(64), expectedBase: base, candidateSha: candidate};
  assert.equal(await api.readPromotion(scope), null);
  assert.deepEqual(await api.promoteIfCurrent(scope), await api.readPromotion(scope));
  await assert.rejects(api.promoteIfCurrent(scope), /base changed/);
  await assert.rejects(api.promoteIfCurrent({...scope, branch: 'main'}), /denied/);
  assert.equal(writes, 1);
});

test('live deployment adapter requires an exact successful GitHub receipt and matching active private Worker', async () => {
  const {makeMikeDeploymentEvidence} = await import('./mike-evidence-github-promotion.mjs');
  const commit = 'b'.repeat(40), engineering = 'c'.repeat(40);
  const version = '12345678-1234-4321-1234-123456789abc';
  let access = true;
  const provider = makeMikeDeploymentEvidence({
    acceptedEngineeringSha: engineering,
    readActiveWorker: async name => {assert.equal(name, 'aksarben-admin-review'); return {version, percentage: 100};},
    checkPrivateAccess: async () => access,
    request: async path => {
      if (path.includes('/statuses')) return [{context: 'alpha-v2/mike-private-staging',
        state: 'success', description: 'aksarben-admin-review ' + version + ' access=required',
        target_url: 'https://github.com/AlphaActivities/aksarbenlocksmiths/actions/runs/14'}];
      if (path.includes('/jobs')) return {jobs: [{name: `verify-mike-candidates (8019, ${commit})`,
        conclusion: 'success', steps: [{name: 'Independently verify immutable Mike queue candidate in Chromium', conclusion: 'success'}]}]};
      if (path.endsWith('/13')) return {id: 13, workflow_id: 449334597, head_sha: engineering,
        event: 'pull_request', status: 'completed', conclusion: 'success'};
      return {id: 14, head_sha: commit, head_branch: 'preview/cloudflare', path: '.github/workflows/cloudflare-staging.yml',
        status: 'completed', conclusion: 'success'};
    }
  });
  assert.equal((await provider.readAcceptedCandidate({
    operationKey: '8019', candidateSha: commit, expectedBase: 'a'.repeat(40), runId: 13
  })).verified, true);
  const target = {repository: 'AlphaActivities/aksarbenlocksmiths', branch: 'preview/cloudflare', commit};
  assert.deepEqual(await provider.readDeployment(target), {verified: true, commit, version, stagingRunId: 14});
  access = false;
  assert.equal(await provider.readDeployment(target), null);
});
