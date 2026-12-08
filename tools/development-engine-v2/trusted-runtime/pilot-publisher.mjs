import { allowedPaths } from '../batch-001-executor.mjs';

const api = '/repos/AlphaActivities/aksarbenlocksmiths';
const refs = Object.freeze({
  probe: 'dev/development-engine-v2-results',
  quarantine: 'dev/development-engine-v2-results',
  dynamicQuarantine: 'dev/development-engine-v2-results',
  luxuryQuarantine: 'review/batch002-acceptance',
  development: 'dev/v2-crm-navigation',
  staging: 'preview/cloudflare'
});
const proofPath = 'tools/development-engine-v2/reports/pilot001-publisher-proof.json';
export const quarantinePath = 'tools/development-engine-v2/qa/batch-001-candidate.json';
export const dynamicQuarantinePath = 'tools/development-engine-v2/qa/dynamic-candidate.json';
const gitSha = /^[0-9a-f]{40}$/;

export async function publishPilotCandidate(request, { mode, base, candidate, acceptance }) {
  const branch = Object.hasOwn(refs, mode) ? refs[mode] : null;
  const permitted = mode === 'probe' ? [proofPath] : mode === 'quarantine' ? [quarantinePath] :
    ['dynamicQuarantine','luxuryQuarantine'].includes(mode) ? [dynamicQuarantinePath] : allowedPaths;
  const entries = Object.entries(candidate ?? {}).sort(([a], [b]) => a.localeCompare(b));
  if (!branch || !gitSha.test(base ?? '') || !entries.length ||
      entries.some(([path, content]) => !permitted.includes(path) || typeof content !== 'string' ||
        !content.trim() || content.length > (mode==='luxuryQuarantine'?160000:70000))) throw Error('Pilot publication is outside scope');
  const encoded = new TextEncoder().encode(JSON.stringify(entries));
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', encoded)),
    x => x.toString(16).padStart(2, '0')).join('');
  if (acceptance?.passed !== true || acceptance.base !== base || acceptance.digest !== digest) {
    throw Error('Exact tested candidate evidence required');
  }

  if (mode === 'staging' && (acceptance.position !== 10 || !gitSha.test(acceptance.sourceSha ?? '') ||
      JSON.stringify(acceptance.verifiedPositions) !== '[1,2,3,4,5,6,7,8,9]')) {
    throw Error('All preceding assignments must be verified before staging');
  }

  const ref = '/git/ref/heads/' + branch;
  async function readHead() {
    const result = await request(api + ref);
    if (result.ref !== 'refs/heads/' + branch || !gitSha.test(result.object?.sha ?? '')) {
      throw Error('Unexpected GitHub branch response');
    }
    return result.object.sha;
  }
  if (await readHead() !== base) throw Error('Pilot publication base moved');
  const parent = await request(api + '/git/commits/' + base);
  if (parent.sha !== base || !gitSha.test(parent.tree?.sha ?? '')) throw Error('Missing exact parent tree');
  const tree = await request(api + '/git/trees', 'POST', {
    base_tree: parent.tree.sha,
    tree: entries.map(([path, content]) => ({ path, content, mode: '100644', type: 'blob' }))
  });
  if (!gitSha.test(tree.sha ?? '') || tree.sha === parent.tree.sha) throw Error('Candidate did not produce a new tree');
  const commit = await request(api + '/git/commits', 'POST', {
    message: ['dynamicQuarantine','luxuryQuarantine'].includes(mode) ? '[skip netlify] Alpha V2 dynamic isolated test request' :
      '[skip netlify] Alpha V2 Batch 001 ' + (mode === 'probe' ? 'publisher verification' : mode === 'quarantine' ? 'isolated test request' : 'verified candidate'),
    tree: tree.sha, parents: [base]
  });
  if (!gitSha.test(commit.sha ?? '') || commit.tree?.sha !== tree.sha ||
      commit.parents?.length !== 1 || commit.parents[0].sha !== base) throw Error('Unexpected candidate commit');
  if (await readHead() !== base) throw Error('Pilot publication base moved before promotion');

  try {
    await request(api + '/git/refs/heads/' + branch, 'PATCH', { sha: commit.sha, force: false });
  } catch {
    // Reconcile the single attempted ref write. Never issue a second PATCH.
    if (await readHead() !== commit.sha) throw Error('Pilot publication uncertain');
    return { sha: commit.sha, tree: tree.sha, reconciled: true };
  }
  if (await readHead() !== commit.sha) throw Error('Pilot publication has no matching ref evidence');
  return { sha: commit.sha, tree: tree.sha, reconciled: false };
}
