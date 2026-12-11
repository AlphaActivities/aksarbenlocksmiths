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
    if (!env.ALPHA_VISUAL_BROWSER) throw Error('Private browser binding unavailable');
    const browser = {async newContext(options) {
      const session = await openBrowser(env.ALPHA_VISUAL_BROWSER);
      try {
        const context = await session.newContext(options);
        return new Proxy(context, {get(target, key) {
          if (key === 'close') return async () => {try {await target.close();} finally {await session.close();}};
          const value = Reflect.get(target, key, target);
          return typeof value === 'function' ? value.bind(target) : value;
        }});
      } catch (error) {await session.close(); throw error;}
    }};
    return {postgres, createClient, browser, authorizeEvidence: async (plan, scope) => matchesMikeEvidenceScope(plan, scope) && (await authorizeEvidence(plan, scope)) === true, acceptedEngineeringSha, signerCommit, reviewed, fetcher, readActiveWorker, checkPrivateAccess, predecessorStorage};
  };
}
