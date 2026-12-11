import {makeMikeEvidenceProviderFactory} from './mike-evidence-provider-factory.mjs';
import {makeMikeEvidenceWorkerExport} from './mike-evidence-worker-export.mjs';

export function makeMikeEvidenceRuntimeExport(WorkflowEntrypoint, createRuntimeProviders) {
  return makeMikeEvidenceWorkerExport(WorkflowEntrypoint, makeMikeEvidenceProviderFactory(createRuntimeProviders));
}
