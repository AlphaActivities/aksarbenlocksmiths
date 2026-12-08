import {pilotCandidateDigest} from './pilot-ci-adapter.mjs';
import {validateMultiPlan} from '../approved-ai-multi.mjs';
import {approvedPatchForTask} from '../approved-patch.mjs';

// The replacement Batch 002 has exactly one private staging destination.
// Never use the production branch, a caller-provided branch, or Netlify.
const REPO='/repos/AlphaActivities/aksarbenlocksmiths';
const BRANCH='preview/cloudflare';
const PATHS=new Set(['src/admin/main.tsx','src/admin/admin.css']);
const SHA=/^[a-f0-9]{40}$/;

export async function publishLuxuryStaging({
 request,approved,base,candidate,receipt,verifyAcceptance,verifyGuards,verifyStanding
}){
 if([request,verifyAcceptance,verifyGuards,verifyStanding].some(x=>typeof x!=='function'))
  throw Error('Protected luxury staging ports unavailable');
 if(approved?.batchId!=='002'||approved?.client!=='mike'||
  approved.policy?.productionAllowed!==false||
  approved.policy?.additionalSpend!==0||
  approved.policy?.stagingOnlyAfterTests!==true||
  approved.policy?.noLiveCustomerDataWrites!==true||
  approved.tasks?.length!==1||receipt?.position!==1||
  receipt?.base!==base||!SHA.test(base??'')||!SHA.test(receipt.sha??''))
  throw Error('Luxury staging scope rejected');
 const execution=approved.tasks[0].execution;
 const plan=execution?.mode==='scoped-ai-multi'?
  validateMultiPlan(execution,approved,1):approvedPatchForTask(approved,1);
 if(!plan)throw Error('Unapproved luxury staging execution plan');
 const paths=(plan.mode==='scoped-ai-multi'?plan.targets:plan.edits).map(t=>t.path).sort();
 if(plan.base!==base||paths.length<1||paths.length>2||
   paths.some(p=>!PATHS.has(p))||!candidate||
   Object.keys(candidate).length!==paths.length||
   Object.keys(candidate).some(p=>!paths.includes(p)))
  throw Error('Luxury staging source or file scope rejected');
 const digest=await pilotCandidateDigest(candidate);
 if(receipt.digest!==digest||receipt.passed!==true||
   !Number.isSafeInteger(receipt.runId)||receipt.runId<1)
  throw Error('Luxury staging acceptance receipt invalid');
 // Check the signed grant and immutable Supabase approval before inspecting writes.
 await verifyStanding(approved);
 await verifyGuards();
 const accepted=await verifyAcceptance({position:1,base,digest,sha:receipt.sha});
 if(accepted?.state!=='passed'||accepted.receipt?.runId!==receipt.runId||
   accepted.receipt?.digest!==digest||accepted.receipt?.base!==base||
   accepted.receipt?.position!==1)
  throw Error('Luxury staging independent acceptance changed');
 const ref=REPO+'/git/ref/heads/'+BRANCH;
 const head=async()=>{
  const current=await request(ref);
  if(current.ref!=='refs/heads/'+BRANCH||!SHA.test(current.object?.sha??''))
   throw Error('Private staging branch unavailable');
  return current.object.sha;
 };
 if(await head()!==base)throw Error('Private staging source moved');
 const parent=await request(REPO+'/git/commits/'+base);
 if(parent.sha!==base||!SHA.test(parent.tree?.sha??''))
  throw Error('Private staging source parent invalid');
 const tree=await request(REPO+'/git/trees','POST',{
  base_tree:parent.tree.sha,
  tree:paths.map(path=>({path,content:candidate[path],mode:'100644',type:'blob'}))
 });
 if(!SHA.test(tree?.sha??'')||tree.sha===parent.tree.sha)
  throw Error('Luxury staging tree refused');
 const commit=await request(REPO+'/git/commits','POST',{
  message:'[skip netlify] Alpha V2 verified Batch 002 private luxury navigation',
  tree:tree.sha,parents:[base]
 });
 if(!SHA.test(commit?.sha??'')||commit.tree?.sha!==tree.sha||
  commit.parents?.length!==1||commit.parents[0].sha!==base)
  throw Error('Luxury staging commit invalid');
 // Revalidate independent signature, production branch guards and fresh
 // acceptance immediately before moving the private staging branch.
 await verifyStanding(approved);
 await verifyGuards();
 const finalAcceptance=await verifyAcceptance({position:1,base,digest,sha:receipt.sha});
 if(finalAcceptance?.state!=='passed'||finalAcceptance.receipt?.runId!==receipt.runId||
  finalAcceptance.receipt?.digest!==digest||finalAcceptance.receipt?.base!==base||
  finalAcceptance.receipt?.position!==1)
  throw Error('Luxury staging final independent acceptance changed');
 if(await head()!==base)throw Error('Private staging moved during verification');
 try{await request(REPO+'/git/refs/heads/'+BRANCH,'PATCH',{
  sha:commit.sha,force:false
 })}catch{
  if(await head()!==commit.sha)throw Error('Private staging publication uncertain');
 }
 if(await head()!==commit.sha)throw Error('Private staging publication not verified');
 return {sha:commit.sha,digest};
}
