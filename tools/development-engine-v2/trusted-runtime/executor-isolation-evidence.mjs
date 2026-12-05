// request must use an installation token minted without repository narrowing.
// A narrowed token cannot establish the full installation boundary.
export async function readFullInstallationEvidence({installation,request}) {
  const ids=[];
  let total;
  for(let page=1;page<=100;page++){
    const result=await request('/installation/repositories?per_page=100&page='+page);
    if(!Number.isSafeInteger(result?.total_count)||!Array.isArray(result.repositories)) throw Error('Invalid installation evidence');
    if(total!==undefined && total!==result.total_count) throw Error('Installation changed during audit');
    total=result.total_count;
    for(const repo of result.repositories){
      if(!Number.isSafeInteger(repo.id)||ids.includes(repo.id)) throw Error('Invalid repository evidence');
      ids.push(repo.id);
    }
    if(ids.length===total) return {repositorySelection:installation.repository_selection,permissions:installation.permissions,repositoryIds:ids,complete:true};
    if(!result.repositories.length||ids.length>total) break;
  }
  throw Error('Incomplete installation evidence');
}
