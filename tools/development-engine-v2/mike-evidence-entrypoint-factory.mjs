import {makeMikeRuntimeProviders} from './mike-evidence-runtime-providers.mjs';
import {makeMikeEvidenceRuntimeExport} from './mike-evidence-runtime-export.mjs';

// The caller must supply independently reviewed identities and authorization.
// No default authorization, deployment, or execution is performed here.
export function makeMikeEvidenceEntrypoint({WorkflowEntrypoint, ...dependencies} = {}) {
  if (typeof WorkflowEntrypoint !== 'function') throw TypeError('Workflow entrypoint required');
  return makeMikeEvidenceRuntimeExport(WorkflowEntrypoint, makeMikeRuntimeProviders(dependencies));
}
