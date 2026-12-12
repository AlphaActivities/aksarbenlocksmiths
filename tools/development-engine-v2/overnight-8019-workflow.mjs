import {assignmentEvidencePrefix} from './assignment-evidence-storage-keys.mjs';
import {VIEWPORTS} from './overnight-8019-evidence-capture.mjs';

// Durable step coordinator for the private Workflow. Ports are supplied by
// the Worker, never by a request. Promotion and completion must be idempotent
// on assignment ID and immutable plan identity, including on step retries.
export async function runMikeEvidenceWorkflow({step, loadAuthorizedPlan, evidence, promote, confirmDeployment, complete}, assignmentId) {
  assignmentEvidencePrefix(assignmentId);
  if (typeof step?.do !== 'function' || typeof evidence?.captureBefore !== 'function' ||
      [loadAuthorizedPlan, evidence, promote, complete].some(port => typeof port !== 'function')) {
    throw Error('Private 8019 workflow dependencies unavailable');
  }
  const retryOptions = {retries: {limit: 2, delay: '10 seconds', backoff: 'exponential'}};
  const promotionOptions = {retries: {limit: 0, delay: '1 second'}, timeout: '1 minute'};
  const plan = await step.do(`${assignmentId} load independently authorized plan`, retryOptions, async () => {
    const authorized = await loadAuthorizedPlan(assignmentId);
    if (authorized?.assignmentId !== assignmentId || authorized.client !== 'mike' ||
        authorized.productionAllowed !== false || authorized.customerDataAccess !== false ||
        authorized.additionalSpendCents !== 0) throw Error('8019 private staging plan denied');
    return authorized;
  });
  // Browser and asset calls are budgeted per viewport. Durable pauses also
  // keep the account below its free-tier browser launch rate.
  const perViewport = typeof evidence.captureBeforeViewport === 'function' &&
    typeof evidence.captureAfterViewport === 'function';
  if (perViewport) {
    if (typeof step.sleep !== 'function') throw Error('Durable browser pacing unavailable');
    for (const [i,viewport] of VIEWPORTS.entries()) {
      if (i > 0) await step.sleep(`${assignmentId} wait for before browser ${viewport}`, '20 seconds');
      await step.do(`${assignmentId} retain before viewport ${viewport}`, promotionOptions, async () => {
        await evidence.captureBeforeViewport(plan.before,viewport);
        return true;
      });
    }
  } else await step.do(`${assignmentId} retain baseline before promotion`, async () => {
    await evidence.captureBefore(plan.before);
    return true;
  });
  // Commit the staging ref at most once. Builds may take minutes; all later
  // attempts read status only and use durable sleeps, never another promotion.
  const split = typeof confirmDeployment === 'function';
  if (split && typeof step.sleep !== 'function') throw Error('Durable private staging wait unavailable');
  const promotion = await step.do(split ? `${assignmentId} promote private staging once` :
    `${assignmentId} promote and verify private staging`, promotionOptions, () => promote(plan));
  let result = promotion;
  if (split) {
    for (let attempt=1;attempt<=13;attempt++) {
      result = await step.do(`${assignmentId} read private staging receipt ${attempt}`, promotionOptions,
        () => confirmDeployment(plan,promotion));
      if (result != null) break;
      if (attempt<13) await step.sleep(`${assignmentId} wait for staging build ${attempt}`, '20 seconds');
    }
  }
  if (result?.verified !== true || result.candidateSha !== plan.candidateSha ||
      result.commit === plan.before.commit || result.version === plan.before.version ||
      !/^[a-f0-9]{40}$/.test(result.commit ?? '') ||
      !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(result.version ?? '') ||
      !Number.isSafeInteger(result.stagingRunId) || result.stagingRunId < 1) {
    throw Error('Independent staging promotion evidence missing');
  }
  const after = {commit: result.commit, version: result.version, stagingRunId: result.stagingRunId};
  const request = {
    before: plan.before, after: {commit: after.commit, version: after.version},
    candidateSha: plan.candidateSha, browserRunId: plan.browserRunId, stagingRunId: after.stagingRunId
  };
  if (perViewport) {
    request.afterCheckpoints = [];
    for (const viewport of VIEWPORTS) {
      await step.sleep(`${assignmentId} wait for after browser ${viewport}`, '20 seconds');
      const checkpoint = await step.do(`${assignmentId} retain after viewport ${viewport}`, promotionOptions,
        () => evidence.captureAfterViewport(request,viewport));
      request.afterCheckpoints.push(checkpoint);
    }
  }
  const verified = await step.do(`${assignmentId} retain and verify six screenshots`, async () => {
    const result = await evidence(request);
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
