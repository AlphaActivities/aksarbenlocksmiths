// Isolated intake contract. No execution, credentials or deployment side effects.
// Structural equivalence is JSON key-order independent, while preserving every value.
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object')
    return Object.fromEntries(Object.keys(value).sort().map(k => [k, canonical(value[k])]));
  return value;
}
export function validateIntake(input, approved) {
  if (!input || !approved || input.batchId !== approved.batchId ||
      input.client !== 'mike' || approved.client !== 'mike' ||
      !/^[0-9]{3,12}$/.test(input.batchId) ||
      input.policy?.additionalSpend !== 0 || input.policy?.productionAllowed !== false ||
      input.policy?.noLiveCustomerDataWrites !== true ||
      input.policy?.stagingOnlyAfterTests !== true ||
      input.policy?.stopOnUnverifiedFailure !== true ||
      input.policy?.autonomousExecutionRequired !== true) throw Error('Unauthorized batch');
  if (!Array.isArray(input.tasks) || input.tasks.length < 1 || input.tasks.length > 300 ||
      !Array.isArray(approved.tasks) || input.tasks.length !== approved.tasks.length) throw Error('Invalid tasks');
  for (const [i,t] of input.tasks.entries()) {
    const a = approved.tasks[i];
    if (!t || !a || t.position !== i+1 || a.position !== t.position ||
        typeof t.objective !== 'string' || !t.objective.trim() || t.objective !== a.objective ||
        typeof t.acceptance !== 'string' || !t.acceptance.trim() || t.acceptance !== a.acceptance ||
        !Array.isArray(t.dependsOn) || t.dependsOn.some(d=>!Number.isInteger(d)||d<1||d>i) ||
        JSON.stringify(t.dependsOn)!==JSON.stringify(a.dependsOn) ||
        JSON.stringify(canonical(t.execution))!==JSON.stringify(canonical(a.execution)) ||
        JSON.stringify(t.assignmentId)!==JSON.stringify(a.assignmentId)) throw Error('Unapproved task');
  }
  return true;
}
// approved must be loaded from an independently trusted, immutable authorization source.
// Never use caller supplied approval. This module is not an authentication boundary.
