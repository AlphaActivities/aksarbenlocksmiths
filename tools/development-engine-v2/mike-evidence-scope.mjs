// Match capture scope against an independently verified standing plan.
// This is a scope check, not a replacement for signature or revocation verification.
export function matchesMikeEvidenceScope(plan, scope) {
  if (!plan || !scope || !['8019','8020'].includes(plan.assignmentId) ||
      scope.assignmentId !== plan.assignmentId || plan.client !== 'mike' ||
      scope.client !== 'mike' || scope.target !== 'private_staging_only') return false;
  for (const item of [plan, scope]) {
    if (item.productionAllowed !== false || item.customerDataAccess !== false ||
        item.additionalSpendCents !== 0) return false;
  }
  const sha = /^[a-f0-9]{40}$/;
  const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
  if (!sha.test(plan.before?.commit ?? '') || !uuid.test(plan.before?.version ?? '') ||
      scope.before?.commit !== plan.before.commit || scope.before?.version !== plan.before.version ||
      !sha.test(plan.candidateSha ?? '') || plan.candidateSha === plan.before.commit ||
      !Number.isSafeInteger(plan.browserRunId) || plan.browserRunId < 1) return false;
  if (scope.phase === 'before') return scope.after === undefined &&
    scope.candidateSha === undefined && scope.browserRunId === undefined && scope.stagingRunId === undefined;
  return scope.phase === undefined && scope.after?.commit === plan.candidateSha &&
    uuid.test(scope.after?.version ?? '') && scope.after.version !== plan.before.version &&
    scope.candidateSha === plan.candidateSha && scope.browserRunId === plan.browserRunId &&
    Number.isSafeInteger(scope.stagingRunId) && scope.stagingRunId > 0;
}
