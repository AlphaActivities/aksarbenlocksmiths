import { resolveDynamicApproval } from './dynamic-approval-registry.mjs';

// Registry is supplied by the independently reviewed control plane, never the candidate.
export function createPinnedApprovalReader(registry, readFileAtCommit) {
  const entries = new Map(Object.entries(registry));
  return async batchId => {
    const commit = entries.get(batchId);
    if (typeof commit !== 'string' || !/^[a-f0-9]{40}$/.test(commit)) throw Error('Batch approval is not registered');
    const path = 'tools/development-engine-v2/requests/batch-' + batchId + '-approval.json';
    const retrieved = await readFileAtCommit({ commit, path });
    if (retrieved?.commit !== commit) throw Error('Approval revision mismatch');
    const manifest = retrieved.manifest;
    if (manifest?.batchId !== batchId) throw Error('Approval batch mismatch');
    return resolveDynamicApproval(manifest, {
      readRegisteredCommit: async id => entries.get(id),
      readPinnedApproval: async request => {
        if (request.commit !== commit || request.path !== path) throw Error('Approval revision mismatch');
        return { commit, manifest };
      }
    });
  };
}
