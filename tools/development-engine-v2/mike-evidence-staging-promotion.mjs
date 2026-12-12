import {assignmentEvidencePrefix} from './assignment-evidence-storage-keys.mjs';

const target = Object.freeze({repository: 'AlphaActivities/aksarbenlocksmiths', branch: 'preview/cloudflare'});

// The provider must implement a compare-and-set promotion and durable lookup
// by operation key. Never retry a mutation whose outcome cannot be reconciled.
export function makeMikeStagingPromotion({readAcceptedCandidate, readPromotion, promoteIfCurrent, readDeployment, deferDeployment = false}) {
  if ([readAcceptedCandidate, readPromotion, promoteIfCurrent, readDeployment].some(port => typeof port !== 'function')) {
    throw Error('Trusted private staging ports required');
  }
  return async plan => {
    assignmentEvidencePrefix(plan.assignmentId);
    if (plan.client !== 'mike' || plan.productionAllowed !== false ||
        plan.customerDataAccess !== false || plan.additionalSpendCents !== 0 ||
        !/^[a-f0-9]{64}$/.test(plan.manifestDigest ?? '')) throw Error('Mike private promotion scope denied');
    const operation = {...target, operationKey: plan.assignmentId + ':' + plan.manifestDigest,
      expectedBase: plan.before.commit, candidateSha: plan.candidateSha};
    const acceptance = await readAcceptedCandidate({...operation, runId: plan.browserRunId});
    if (acceptance?.verified !== true || acceptance.candidateSha !== plan.candidateSha ||
        acceptance.baseCommit !== plan.before.commit || acceptance.runId !== plan.browserRunId) {
      throw Error('Independent candidate acceptance differs from signed plan');
    }
    let receipt = await readPromotion(operation);
    if (!receipt) {
      try {
        receipt = await promoteIfCurrent(operation);
      } catch {
        receipt = await readPromotion(operation);
        if (!receipt) throw Error('Private promotion outcome unresolved');
      }
    }
    if (receipt?.operationKey !== operation.operationKey || receipt.baseCommit !== plan.before.commit ||
        receipt.candidateSha !== plan.candidateSha || !/^[a-f0-9]{40}$/.test(receipt.commit ?? '') ||
        receipt.commit === plan.before.commit) throw Error('Private promotion receipt differs from signed plan');
    if (deferDeployment) {
      if (receipt.commit !== plan.candidateSha) throw Error('Private promotion commit differs from the exact candidate');
      return receipt;
    }
    const deployed = await makeMikeStagingConfirmation({readDeployment, requireExactCandidate:false})(plan, receipt);
    if (!deployed) throw Error('Independent private deployment not verified');
    return deployed;
  };
}

export function makeMikeStagingConfirmation({readDeployment, requireExactCandidate = true}) {
  if (typeof readDeployment !== 'function') throw Error('Private deployment evidence reader required');
  return async (plan, receipt) => {
    assignmentEvidencePrefix(plan.assignmentId);
    if (plan.client !== 'mike' || plan.productionAllowed !== false ||
        plan.customerDataAccess !== false || plan.additionalSpendCents !== 0 ||
        receipt?.operationKey !== plan.assignmentId + ':' + plan.manifestDigest ||
        receipt.baseCommit !== plan.before.commit || receipt.candidateSha !== plan.candidateSha ||
        receipt.commit === plan.before.commit || (requireExactCandidate && receipt.commit !== plan.candidateSha) ||
        !/^[a-f0-9]{40}$/.test(receipt.commit ?? '')) throw Error('Private promotion receipt differs from signed plan');
    const deployed = await readDeployment({...target, commit: receipt.commit});
    if (deployed == null) return null;
    if (deployed.verified !== true || deployed.commit !== receipt.commit ||
        deployed.version === plan.before.version ||
        !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(deployed.version ?? '') ||
        !Number.isSafeInteger(deployed.stagingRunId) || deployed.stagingRunId < 1) {
      throw Error('Independent private deployment not verified');
    }
    return {verified: true, candidateSha: plan.candidateSha, commit: deployed.commit,
      version: deployed.version, stagingRunId: deployed.stagingRunId};
  };
}
