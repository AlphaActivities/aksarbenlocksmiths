import {makeMikeAuthenticatedGitHub} from './mike-evidence-authenticated-github.mjs';
import {makeMikeAuthenticatedEvidence} from './mike-evidence-installation.mjs';

export function makeMikeGitHubProviders(env,{reviewed,fetcher=fetch}={}){
 if(env?.ALPHA_V2_MIKE_EVIDENCE_ENABLED!=='1') throw Error('Mike evidence execution disabled');
 const readEvidence=makeMikeAuthenticatedEvidence(env,{fetcher});
 return makeMikeAuthenticatedGitHub(env,{readEvidence,reviewed,fetcher});
}
