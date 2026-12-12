import {makeMikeActiveWorker} from './mike-evidence-cloudflare-deployment.mjs';
import {makeMikePrivateAccess} from './mike-evidence-private-access.mjs';
import {makeMikePredecessorStorage} from './mike-evidence-predecessor-storage.mjs';
import {makeMikeGitHubProviders} from './mike-evidence-github-providers.mjs';
import {makeMikeVersionAssets} from './mike-evidence-service-assets.mjs';

export function makeMikeEvidenceProviderFactory(createRuntimeProviders) {
  if(typeof createRuntimeProviders !== 'function') throw TypeError('Runtime provider factory required');
  return async function createProviders(env) {
    if(env?.ALPHA_V2_MIKE_EVIDENCE_ENABLED !== '1') throw Error('Mike evidence execution disabled');
    const runtime = await createRuntimeProviders(env);
    const github = makeMikeGitHubProviders(env,{reviewed:runtime.reviewed,fetcher:runtime.fetcher});
    const openVersionAssets = makeMikeVersionAssets(env.ALPHA_VISUAL_ASSETS);
    const predecessorStorage = makeMikePredecessorStorage(env, runtime.createClient);
    const readActiveWorker = makeMikeActiveWorker(env, runtime.fetcher);
    const checkPrivateAccess = makeMikePrivateAccess(env, runtime.fetcher);
    return {...runtime,...github,openVersionAssets,predecessorStorage,readActiveWorker,checkPrivateAccess};
  };
}
