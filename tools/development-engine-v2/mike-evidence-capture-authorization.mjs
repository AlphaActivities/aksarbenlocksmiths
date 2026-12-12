const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const sameRevision = (a,b) => a?.commit === b?.commit && a?.version === b?.version;
export function makeMikeCaptureAuthorization({loadAuthorizedPlan, readDeployment}) {
  if (typeof loadAuthorizedPlan !== 'function' || typeof readDeployment !== 'function') throw Error('Capture authorization dependencies unavailable');
  return async (plan, scope) => {
    if (!plan || !scope || !['8019','8020'].includes(plan.assignmentId) ||
        scope.assignmentId !== plan.assignmentId || scope.client !== 'mike' ||
        scope.target !== 'private_staging_only' || scope.productionAllowed !== false ||
        scope.customerDataAccess !== false || scope.additionalSpendCents !== 0) return false;
    const fresh = await loadAuthorizedPlan({assignmentId:plan.assignmentId,manifestDigest:plan.manifestDigest,lease:plan.lease});
    if (fresh.assignmentId !== plan.assignmentId || fresh.manifestDigest !== plan.manifestDigest ||
        fresh.lease !== plan.lease || fresh.signerCommit !== plan.signerCommit ||
        fresh.candidateSha !== plan.candidateSha || fresh.browserRunId !== plan.browserRunId ||
        !sameRevision(fresh.before,plan.before) || !sameRevision(scope.before,fresh.before)) return false;
    if (scope.phase === 'before') {
      if (scope.after !== undefined || scope.candidateSha !== undefined) return false;
      const deployed = await readDeployment(fresh.before);
      return deployed?.receipt?.state === 'verified' && deployed.receipt.sha === fresh.before.commit &&
        deployed.receipt.version === fresh.before.version;
    }
    if (scope.phase !== undefined || scope.candidateSha !== fresh.candidateSha ||
        scope.browserRunId !== fresh.browserRunId || scope.after?.commit !== fresh.candidateSha ||
        !uuid.test(scope.after?.version ?? '') || scope.after.version === fresh.before.version ||
        !Number.isSafeInteger(scope.stagingRunId) || scope.stagingRunId < 1) return false;
    const deployed = await readDeployment(scope.after);
    return deployed?.receipt?.state === 'verified' && deployed.receipt.sha === scope.after.commit &&
      deployed.receipt.version === scope.after.version;
  };
}
