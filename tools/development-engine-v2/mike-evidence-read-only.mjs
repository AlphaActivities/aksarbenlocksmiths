const allowed=/^\/repos\/AlphaActivities\/aksarbenlocksmiths\/(?:actions\/runs\/[1-9][0-9]*(?:\/jobs\?per_page=100)?|commits\/[a-f0-9]{40}\/statuses\?per_page=100)$/;
export function makeMikeReadOnlyEvidence({token,fetcher=fetch}={}){
 if(typeof token!=='string'||!token.trim()) throw Error('Independent evidence credential missing');
 return async path=>{
  if(typeof path!=='string'||!allowed.test(path)) throw Error('Evidence endpoint outside reviewed scope');
  const response=await fetcher('https://api.github.com'+path,{method:'GET',redirect:'error',headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'Alpha-V2-private-evidence'}});
  if(!response.ok) throw Error('Independent evidence read failed: '+response.status);
  return response.json();
 };
}
