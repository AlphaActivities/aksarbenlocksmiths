import {applyProposal} from './batch-001-executor.mjs';
import {requireCandidatePaths} from './batch002-path-policy.mjs';

const commitSha = /^[a-f0-9]{40}$/;

// An execution plan must be present in the independently reviewed approval.
// The caller's manifest is never allowed to supply or override these edits.
export function approvedPatchForTask(approved, position) {
  if (!Number.isInteger(position) || position < 1 || position > 300)
    throw Error('Invalid approved patch position');
  const task = approved?.tasks?.[position - 1];
  if (!task || task.position !== position) throw Error('Approved task unavailable');
  const plan = task.execution;
  if (plan === undefined || ['scoped-ai-anchor','scoped-ai-multi','verify-only'].includes(plan?.mode)) return null;
  if (!plan || plan.mode !== 'approved-edits' || !commitSha.test(plan.base ?? '') ||
      !Array.isArray(plan.edits) || plan.edits.length < 1 || plan.edits.length > 8 ||
      Object.keys(plan).some(k => !['mode', 'base', 'edits'].includes(k)))
    throw Error('Invalid approved patch plan');
  requireCandidatePaths(approved,position,plan.edits.map(edit=>edit?.path));
  let size = 0;
  for (const edit of plan.edits) {
    if (!edit || Object.keys(edit).some(k => !['path', 'before', 'after'].includes(k)) ||
        typeof edit.before !== 'string' ||
        !edit.before || typeof edit.after !== 'string' || edit.before === edit.after)
      throw Error('Unapproved patch edit');
    size += edit.before.length + edit.after.length;
  }
  if (size > 16000) throw Error('Approved patch exceeds change budget');
  return plan;
}

export function approvedPatchProposal({approved, position, base, files}) {
  const plan = approvedPatchForTask(approved, position);
  if (!plan || base !== plan.base) throw Error('Approved patch source mismatch');
  const proposal = {base, edits: plan.edits};
  // Validate every anchor before the proposal can leave the trusted executor.
  for(const edit of proposal.edits){
   const source=files?.[edit.path];
   if(typeof source!=='string'||source.indexOf(edit.before)<0||source.indexOf(edit.before)!==source.lastIndexOf(edit.before))
    throw Error('Approved patch anchor missing or ambiguous');
  }
  // All candidates remain bound to the exact approved edits and source SHA.
  return proposal;
}

export function assertApprovedPatchCandidate({approved, position, base, files, candidate}) {
  const proposal = approvedPatchProposal({approved, position, base, files});
  const complete={...files};
  for(const edit of proposal.edits)complete[edit.path]=complete[edit.path].replace(edit.before,()=>edit.after);
  const expected = Object.fromEntries(Object.entries(complete).filter(([path, data]) => data !== files[path]));
  const paths = Object.keys(expected);
  if (!candidate || paths.length < 1 || Object.keys(candidate).length !== paths.length ||
      paths.some(path => !Object.hasOwn(candidate, path) || candidate[path] !== expected[path]))
    throw Error('Candidate differs from independently approved patch');
  return true;
}
