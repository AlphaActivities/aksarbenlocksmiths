import {validateFreshVerificationRequest} from './verification-fresh-request.mjs';
const REPO='/repos/AlphaActivities/aksarbenlocksmiths';
const BRANCH='dev/development-engine-v2-results';
const FILE='tools/development-engine-v2/qa/verification-request.json';
const SHA=/^[a-f0-9]{40}$/;
// The only write scope is an isolated request JSON file on the existing
// quarantine branch. No application source, staging, or production writes.
export async function publishFreshVerificationRequest({approved,envelope,request,verifyGuards}){
 validateFreshVerificationRequest(envelope,approved);
 if(typeof request!=='function'||typeof verifyGuards!=='function')throw Error('Missing independently scoped GitHub publisher');
 await verifyGuards();
 const ref=REPO+'/git/ref/heads/'+BRANCH;
 const readHead=async()=>{
  const response=await request(ref);
  if(response?.ref!=='refs/heads/'+BRANCH||!SHA.test(response.object?.sha??''))throw Error('Invalid quarantine GitHub branch');
  return response.object.sha;
 };
 const head=await readHead();
 const parent=await request(REPO+'/git/commits/'+head);
 if(parent?.sha!==head||!SHA.test(parent.tree?.sha??''))throw Error('Invalid quarantine parent commit');
 const tree=await request(REPO+'/git/trees','POST',{
  base_tree:parent.tree.sha,
  tree:[{path:FILE,mode:'100644',type:'blob',content:JSON.stringify(envelope)+'\n'}]
 });
 if(!SHA.test(tree?.sha??'')||tree.sha===parent.tree.sha)throw Error('Quarantine request produced no change');
 const commit=await request(REPO+'/git/commits','POST',{
  message:'[skip netlify] Alpha V2 isolated verification request',
  tree:tree.sha,parents:[head]
 });
 if(!SHA.test(commit?.sha??'')||commit.tree?.sha!==tree.sha||
  commit.parents?.length!==1||commit.parents[0]?.sha!==head)
  throw Error('Untrusted quarantine request commit');
 if(await readHead()!==head)throw Error('Quarantine head moved before request promotion');
 try{
  await request(REPO+'/git/refs/heads/'+BRANCH,'PATCH',{sha:commit.sha,force:false});
 }catch(error){
  if(await readHead()!==commit.sha)throw Error('Quarantine request publication uncertain');
  return {sha:commit.sha,branch:BRANCH,reconciled:true,path:FILE};
 }
 if(await readHead()!==commit.sha)throw Error('Unconfirmed quarantine request publication');
 return {sha:commit.sha,branch:BRANCH,reconciled:false,path:FILE};
}
