import {makeMikeAuthenticatedGitHub} from './mike-evidence-authenticated-github.mjs';
import {makeMikeReadOnlyEvidence} from './mike-evidence-read-only.mjs';

export function makeMikeGitHubProviders(env,{reviewed,fetcher=fetch}={}){
 if(env?.ALPHA_V2_MIKE_EVIDENCE_ENABLED!=='1') throw Error('Mike evidence execution disabled');
 const readEvidence=makeMikeReadOnlyEvidence({token:env.MIKE_EVIDENCE_GITHUB_READ_TOKEN,fetcher});
 return makeMikeAuthenticatedGitHub(env,{readEvidence,reviewed,fetcher});
}
