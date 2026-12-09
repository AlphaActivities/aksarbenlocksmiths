import {pilotCandidateDigest} from './pilot-ci-adapter.mjs';
const repo='/repos/AlphaActivities/aksarbenlocksmiths';
const branch='preview/cloudflare',path='src/admin/Settings.tsx';
const sha=/^[a-f0-9]{40}$/;
export async function publishDynamicStaging({request,approved,base,candidate,receipt,verifyAcceptance,verifyGuards}){
 if(!['011','902'].includes(approved?.batchId)||approved.client!=='mike'||approved.policy?.productionAllowed!==false||approved.policy?.stagingOnlyAfterTests!==true||receipt?.position!==1||receipt.base!==base||!sha.test(base)||!sha.test(receipt.sha??'')||Object.keys(candidate??{}).join(',')!==path)throw Error('Staging scope rejected');
 if(approved.batchId==='902'&&base!=='8933908a8e6e7e72982985b4efb07d1fb1842eaf')throw Error('Batch 902 base rejected');
 const digest=await pilotCandidateDigest(candidate);
 if(receipt.digest!==digest||receipt.passed!==true)throw Error('Exact candidate required');
 await verifyGuards();
 const verified=await verifyAcceptance({position:1,base,digest,sha:receipt.sha});
 if(verified.state!=='passed'||verified.receipt.runId!==receipt.runId||verified.receipt.digest!==digest)throw Error('Acceptance mismatch');
 return publishVerifiedStagingFile({request,base,file:path,content:candidate[path],digest,
  message:'[skip netlify] Alpha V2 verified dynamic staging candidate'});
}

export async function publishVerifiedOvernightV4Staging({request,grant,candidate,accepted,verifyGuards}){
 const path='src/admin/admin.css';
 if(grant?.verified!==true||grant.assignmentId!=='8018'||grant.batchId!=='0800'||
    grant.productionAllowed!==false||grant.additionalSpend!==0||
    grant.sourceCommit!=='94ec26a7f0536afd42c9a94df73162225de783b5'||
    grant.manifestDigest!=='78851cb53b64ae7093ffbac11a244028621caea358011f0b9e5f22992485e5b9'||
    accepted?.passed!==true||accepted.base!==grant.sourceCommit||accepted.position!==1||
    !sha.test(accepted.sha??'')||Object.keys(candidate??{}).join(',')!==path||
    typeof candidate[path]!=='string'||typeof verifyGuards!=='function')
  throw Error('Overnight v4 staging scope rejected');
 const digest=await pilotCandidateDigest(candidate);
 if(digest!==accepted.digest)throw Error('Exact v4 staged candidate required');
 await verifyGuards();
 return publishVerifiedStagingFile({request,base:grant.sourceCommit,file:path,content:candidate[path],digest,
  message:'[skip netlify] Alpha V2 exact overnight v4 8018 candidate'});
}

async function publishVerifiedStagingFile({request,base,file,content,digest,message}){
 const ref=repo+'/git/ref/heads/'+branch;
 const head=async()=>{const r=await request(ref);if(r.ref!=='refs/heads/'+branch||!sha.test(r.object?.sha??''))throw Error('Invalid staging ref');return r.object.sha;};
 if(await head()!==base)throw Error('Staging base moved');
 const parent=await request(repo+'/git/commits/'+base);
 if(parent.sha!==base||!sha.test(parent.tree?.sha??''))throw Error('Invalid parent');
 const tree=await request(repo+'/git/trees','POST',{base_tree:parent.tree.sha,tree:[{path:file,content,mode:'100644',type:'blob'}]});
 if(!sha.test(tree.sha??'')||tree.sha===parent.tree.sha)throw Error('Invalid tree');
 const commit=await request(repo+'/git/commits','POST',{message,tree:tree.sha,parents:[base]});
 if(!sha.test(commit.sha??'')||commit.tree?.sha!==tree.sha||commit.parents?.length!==1||commit.parents[0].sha!==base)throw Error('Invalid commit');
 if(await head()!==base)throw Error('Staging base moved');
 try{await request(repo+'/git/refs/heads/'+branch,'PATCH',{sha:commit.sha,force:false});}catch{if(await head()!==commit.sha)throw Error('Staging publication uncertain');}
 if(await head()!==commit.sha)throw Error('Staging ref mismatch');
 return {sha:commit.sha,digest};
}
export async function readStagingReceipt(request,commit){
 if(!sha.test(commit??''))throw Error('Invalid staging commit');
 const statuses=await request(repo+'/commits/'+commit+'/statuses?per_page=50');
 if(!Array.isArray(statuses))throw Error('Invalid statuses');
 const s=statuses.find(x=>x.context==='alpha-v2/mike-private-staging'&&x.creator?.login==='github-actions[bot]');
 if(!s||s.state==='pending')return {state:'pending'};
 if(s.state!=='success')throw Error('Staging deployment failed');
 const version=/^aksarben-admin-review ([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}) access=required$/.exec(s.description??'')?.[1];
 const runId=/^https:\/\/github\.com\/AlphaActivities\/aksarbenlocksmiths\/actions\/runs\/([1-9][0-9]*)$/.exec(s.target_url??'')?.[1];
 if(!version||!Number.isSafeInteger(Number(runId))||!runId)throw Error('Invalid staging receipt');
 const run=await request(repo+'/actions/runs/'+runId);
 if(run.status!=='completed')return {state:'pending'};
 if(run.id!==Number(runId)||run.head_sha!==commit||run.head_branch!==branch||run.path!=='.github/workflows/cloudflare-staging.yml'||run.event!=='push'||run.conclusion!=='success'||run.repository?.full_name!=='AlphaActivities/aksarbenlocksmiths')throw Error('Staging workflow identity mismatch');
 return {state:'verified',sha:commit,version,runId:Number(runId)};
}

export async function awaitStagingReceipt({step,poll,commit,prefix}){
 for(let i=0;i<20;i++){
  const result=await step.do(prefix+'-staging-poll-'+i,{retries:{limit:0,delay:'1 second'},timeout:'60 seconds'},()=>poll(commit));
  if(result.state==='verified'&&result.sha===commit)return result;
  if(result.state!=='pending')throw Error('Unexpected staging receipt');
  if(i<19)await step.sleep(prefix+'-staging-wait-'+i,'30 seconds');
 }
 throw Error('Staging receipt deadline exceeded');
}
