import { makeMikeEvidenceWorkflowEntry } from './mike-evidence-workflow-entry.mjs';
import { composeMikeEvidencePorts } from './mike-evidence-compose.mjs';

// No deployment or activation occurs when this module is imported.
export function makeMikeEvidenceWorkerExport(WorkflowEntrypoint, createProviders) {
  if (typeof WorkflowEntrypoint !== 'function' || typeof createProviders !== 'function') {
    throw new TypeError('Trusted runtime entrypoint and provider factory required');
  }
  return makeMikeEvidenceWorkflowEntry(WorkflowEntrypoint, async env => {
    if (env?.ALPHA_V2_MIKE_EVIDENCE_ENABLED !== '1') throw new Error('Mike evidence execution disabled');
    return composeMikeEvidencePorts(env, await createProviders(env));
  });
}
