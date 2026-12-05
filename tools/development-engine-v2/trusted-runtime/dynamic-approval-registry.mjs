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
  const submitted = canonical(input);
  const approved = canonical(approval.manifest);
  validateIntake(submitted, approved);
  if (JSON.stringify(submitted) !== JSON.stringify(approved)) throw Error('Submitted manifest differs from approval');
  return { commit, manifest: approved };
}
