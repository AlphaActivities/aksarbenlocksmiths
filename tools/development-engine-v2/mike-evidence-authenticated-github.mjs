import {makeMikeScopedGitHubTransport} from './mike-evidence-github-transport.mjs';
import {withMikeGitHubInstallation,verifyMikeProductionGuards} from './trusted-runtime/mike-github-identity.mjs';

export function makeMikeAuthenticatedGitHub(env,{readEvidence,reviewed,fetcher=fetch}={}){
 if(typeof readEvidence!=='function') throw Error('Authenticated read-only evidence capability required');
 const withInstallation=operation=>withMikeGitHubInstallation(env,operation,{fetcher});
 return {
  request:makeMikeScopedGitHubTransport({withInstallation,readEvidence}),
  async verifyPrivateStagingGuards(){
   const result=await withInstallation(request=>verifyMikeProductionGuards(request,env.GITHUB_APP_ID,reviewed));
   return result?.client==='mike';
  }
 };
}
