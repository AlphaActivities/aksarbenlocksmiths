import { validateIntake } from '../dynamic-intake.mjs';

const batchIdPattern = /^[0-9]{3,12}$/;
const commitPattern = /^[a-f0-9]{40}$/;

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
  }
  return value;
}

export function assertExactApproval(submitted, approved) {
  const actual = canonical(submitted);
  const pinned = canonical(approved);
  validateIntake(actual, pinned);
  if (JSON.stringify(actual) !== JSON.stringify(pinned)) throw Error('Submitted manifest differs from approval');
  return pinned;
}

// Both readers must be bound to trusted control-plane services. The request
// supplies neither the approval revision nor the contents of that approval.
export async function resolveDynamicApproval(input, { readRegisteredCommit, readPinnedApproval }) {
  const batchId = input?.batchId;
  if (typeof batchId !== 'string' || !batchIdPattern.test(batchId)) throw Error('Invalid batch ID');
  const commit = await readRegisteredCommit(batchId);
  if (typeof commit !== 'string' || !commitPattern.test(commit)) throw Error('Batch approval is not registered');
  const path = 'tools/development-engine-v2/requests/batch-' + batchId + '-approval.json';
  const approval = await readPinnedApproval({ commit, path });
  if (approval?.commit !== commit) throw Error('Approval revision mismatch');
  return { commit, manifest: assertExactApproval(input, approval.manifest) };
}
