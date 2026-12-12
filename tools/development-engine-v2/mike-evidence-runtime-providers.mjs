import {makeMikeEvidenceBrowser} from './mike-evidence-browser-runtime.mjs';
import {matchesMikeEvidenceScope} from './mike-evidence-scope.mjs';
import {makeMikeActiveWorker} from './mike-evidence-cloudflare-deployment.mjs';
import {makeMikePrivateAccess} from './mike-evidence-private-access.mjs';
import {makeMikePredecessorStorage} from './mike-evidence-predecessor-storage.mjs';

export function makeMikeRuntimeProviders({postgres, createClient, openBrowser, authorizeEvidence, acceptedEngineeringSha, signerCommit, reviewed, fetcher = fetch} = {}) {
  if ([postgres, createClient, openBrowser, authorizeEvidence, fetcher].some(fn => typeof fn !== 'function')) throw TypeError('Trusted runtime dependencies required');
  if (![acceptedEngineeringSha, signerCommit].every(sha => /^[a-f0-9]{40}$/.test(sha ?? ''))) throw Error('Pinned engineering and signer identities required');
  return async function createRuntimeProviders(env) {
    if (env?.ALPHA_V2_MIKE_EVIDENCE_ENABLED !== '1') throw Error('Mike evidence execution disabled');
    const readActiveWorker = makeMikeActiveWorker(env, fetcher);
    const checkPrivateAccess = makeMikePrivateAccess(env, fetcher);
    const predecessorStorage = makeMikePredecessorStorage(env, createClient);
    const browser = makeMikeEvidenceBrowser(env, openBrowser);
    return {postgres, createClient, browser, authorizeEvidence: async (plan, scope) => matchesMikeEvidenceScope(plan, scope) && (await authorizeEvidence(plan, scope)) === true, acceptedEngineeringSha, signerCommit, reviewed, fetcher, readActiveWorker, checkPrivateAccess, predecessorStorage};
  };
}
