import {pilotCandidateDigest} from './pilot-ci-adapter.mjs';
import {validateMultiPlan} from '../approved-ai-multi.mjs';
// Independently verified, two-file entrance styling staging only.
// Existing production branches and Netlify cannot be targeted here.
const repo='/repos/AlphaActivities/aksarbenlocksmiths';
const branch='preview/cloudflare';
const sha=/^[a-f0-9]{40}$/;
const exactPaths=['src/admin/Entrance.tsx','src/admin/admin.css'];
export async function publishStandingStaging({request,approved,base,candidate,receipt,verifyAcceptance,verifyGuards,verifyStanding}){
 if(typeof request!=='function'||typeof verifyAcceptance!=='function'||typeof verifyGuards!=='function'||typeof verifyStanding!=='function')
  throw Error('Trusted standing staging ports absent');
 if(approved?.client!=='mike'||approved?.policy?.productionAllowed!==false||
    approved?.policy?.stagingOnlyAfterTests!==true||approved?.policy?.additionalSpend!==0||
    approved?.policy?.noLiveCustomerDataWrites!==true||approved.tasks?.length!==1||
    receipt?.position!==1||receipt.base!==base||!sha.test(base??'')||!sha.test(receipt.sha??''))
  throw Error('Standing staging scope rejected');
 const plan=validateMultiPlan(approved.tasks[0].execution);
 const paths=plan.targets.map(t=>t.path).sort();
 if(plan.base!==base||JSON.stringify(paths)!==JSON.stringify(exactPaths.sort())||
    !candidate||Object.keys(candidate).length!==2||Object.keys(candidate).some(p=>!paths.includes(p)))
  throw Error('Standing staging source or paths rejected');
 const digest=await pilotCandidateDigest(candidate);
 if(receipt.digest!==digest||receipt.passed!==true||!Number.isSafeInteger(receipt.runId)||receipt.runId<1)
  throw Error('Standing staging receipt rejected');
 await verifyStanding(approved);
 await verifyGuards();
 const checked=await verifyAcceptance({position:1,base,digest,sha:receipt.sha});
 if(checked?.state!=='passed'||checked.receipt?.runId!==receipt.runId||
    checked.receipt?.digest!==digest||checked.receipt?.base!==base||
    checked.receipt?.position!==1)
  throw Error('Standing acceptance mismatch');
 const ref=repo+'/git/ref/heads/'+branch;
 const head=async()=>{
  const r=await request(ref);
  if(r.ref!=='refs/heads/'+branch||!sha.test(r.object?.sha??''))throw Error('Unexpected private staging ref');
  return r.object.sha;
 };
 if(await head()!==base)throw Error('Staging base moved');
 const parent=await request(repo+'/git/commits/'+base);
 if(parent.sha!==base||!sha.test(parent.tree?.sha??''))throw Error('Standing staging parent mismatch');
 const tree=await request(repo+'/git/trees','POST',{base_tree:parent.tree.sha,tree:paths.map(path=>({path,content:candidate[path],mode:'100644',type:'blob'}))});
 if(!sha.test(tree?.sha??'')||tree.sha===parent.tree.sha)throw Error('Standing staging tree invalid');
 const commit=await request(repo+'/git/commits','POST',{message:'[skip netlify] Alpha V2 independently verified standing preview',tree:tree.sha,parents:[base]});
 if(!sha.test(commit?.sha??'')||commit.tree?.sha!==tree.sha||commit.parents?.length!==1||commit.parents[0].sha!==base)throw Error('Standing staging commit invalid');
 // Recheck independent revocation immediately before the irreversible ref update.
 await verifyStanding(approved);
 if(await head()!==base)throw Error('Staging ref moved');
 try{await request(repo+'/git/refs/heads/'+branch,'PATCH',{sha:commit.sha,force:false});}
 catch{if(await head()!==commit.sha)throw Error('Standing staging publication uncertain');}
 if(await head()!==commit.sha)throw Error('Standing staging ref mismatch');
 return {sha:commit.sha,digest};
}
