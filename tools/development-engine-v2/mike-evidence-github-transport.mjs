const root='/repos/AlphaActivities/aksarbenlocksmiths';
const ref=root+'/git/refs/heads/preview/cloudflare';
const sha='[a-f0-9]{40}';
const contentRead=new RegExp('^'+root+'/(?:git/ref/heads/preview/cloudflare|commits/'+sha+')$');
const evidenceRead=new RegExp('^'+root+'/(?:actions/runs/[1-9][0-9]*(?:/jobs\\?per_page=100)?|commits/'+sha+'/statuses\\?per_page=100)$');
export function makeMikeScopedGitHubTransport({withInstallation,readEvidence}) {
  if(typeof withInstallation!=='function'||typeof readEvidence!=='function') throw TypeError('Separate authenticated GitHub capabilities required');
  return async (path, options={})=>{
    const method=options.method??'GET';
    if(method==='GET'&&options.body===undefined){
      if(contentRead.test(path)) return withInstallation(request=>request(path,'GET'));
      if(evidenceRead.test(path)) return readEvidence(path);
    }
    if(method==='PATCH'&&path===ref&&options.body?.force===false&&
      new RegExp('^'+sha+'$').test(options.body.sha??'')&&
      Object.keys(options.body).sort().join(',')==='force,sha'){
      return withInstallation(request=>request(path,'PATCH',options.body));
    }
    throw Error('GitHub capability outside Mike private staging scope');
  };
}
