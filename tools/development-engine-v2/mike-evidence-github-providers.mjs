import {makeMikeAuthenticatedGitHub} from './mike-evidence-authenticated-github.mjs';
import {makeMikeAuthenticatedEvidence} from './mike-evidence-installation.mjs';
import {makeMikeReadOnlyEvidence} from './mike-evidence-read-only.mjs';

export function makeMikeGitHubProviders(env,{reviewed,fetcher=fetch}={}){
 if(env?.ALPHA_V2_MIKE_EVIDENCE_ENABLED!=='1') throw Error('Mike evidence execution disabled');
 const appConfigured=['MIKE_EVIDENCE_GITHUB_APP_ID','MIKE_EVIDENCE_GITHUB_INSTALLATION_ID','MIKE_EVIDENCE_GITHUB_PRIVATE_KEY'].some(key=>env[key]!==undefined);
 const token=env.MIKE_EVIDENCE_GITHUB_READ_TOKEN;
 if(appConfigured && token!==undefined) throw Error('Ambiguous evidence credential configuration');
 const readEvidence=appConfigured ? makeMikeAuthenticatedEvidence(env,{fetcher}) : makeMikeReadOnlyEvidence({token,fetcher});
 return makeMikeAuthenticatedGitHub(env,{readEvidence,reviewed,fetcher});
}
