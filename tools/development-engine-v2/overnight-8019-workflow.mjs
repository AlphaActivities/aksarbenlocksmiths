import {assignmentEvidencePrefix} from './assignment-evidence-storage-keys.mjs';

// Durable step coordinator for the private Workflow. Ports are supplied by
// the Worker, never by a request. Promotion and completion must be idempotent
// on assignment ID and immutable plan identity, including on step retries.
export async function runMikeEvidenceWorkflow({step, loadAuthorizedPlan, evidence, promote, complete}, assignmentId) {
  assignmentEvidencePrefix(assignmentId);
  if (typeof step?.do !== 'function' || typeof evidence?.captureBefore !== 'function' ||
      [loadAuthorizedPlan, evidence, promote, complete].some(port => typeof port !== 'function')) {
    throw Error('Private 8019 workflow dependencies unavailable');
  }
  const retryOptions = {retries: {limit: 2, delay: '10 seconds', backoff: 'exponential'}};
  const promotionOptions = {retries: {limit: 0}};
  const plan = await step.do(`${assignmentId} load independently authorized plan`, retryOptions, async () => {
    const authorized = await loadAuthorizedPlan(assignmentId);
    if (authorized?.assignmentId !== assignmentId || authorized.client !== 'mike' ||
        authorized.productionAllowed !== false || authorized.customerDataAccess !== false ||
        authorized.additionalSpendCents !== 0) throw Error('8019 private staging plan denied');
    return authorized;
  });
  await step.do(`${assignmentId} retain baseline before promotion`, async () => {
    await evidence.captureBefore(plan.before);
    return true;
  });
  const after = await step.do(`${assignmentId} promote and verify private staging`, promotionOptions, async () => {
    const result = await promote(plan);
    if (result?.verified !== true || result.candidateSha !== plan.candidateSha ||
        result.commit === plan.before.commit || result.version === plan.before.version ||
        !/^[a-f0-9]{40}$/.test(result.commit ?? '') ||
        !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(result.version ?? '') ||
        !Number.isSafeInteger(result.stagingRunId) || result.stagingRunId < 1) {
      throw Error('Independent staging promotion evidence missing');
    }
    return {commit: result.commit, version: result.version, stagingRunId: result.stagingRunId};
  });
  const verified = await step.do(`${assignmentId} retain and verify six screenshots`, async () => {
    const result = await evidence({
      before: plan.before, after: {commit: after.commit, version: after.version},
      candidateSha: plan.candidateSha, browserRunId: plan.browserRunId, stagingRunId: after.stagingRunId
    });
    if (result?.receipt?.verified !== true ||
        !/^[a-f0-9]{64}$/.test(result.visualEvidenceDigest ?? '')) {
      throw Error('8019 visual receipt missing');
    }
    return result;
  });
  return step.do(`${assignmentId} record verified completion and notification`, async () => {
    const confirmation = await complete({plan, after, ...verified});
    if (confirmation?.assignmentId !== assignmentId || confirmation.status !== 'verified' ||
        confirmation.visualEvidenceDigest !== verified.visualEvidenceDigest) {
      throw Error('Durable assignment completion missing');
    }
    return confirmation;
  });
}

export function run8019Workflow(ports) {
  return runMikeEvidenceWorkflow(ports, '8019');
}
