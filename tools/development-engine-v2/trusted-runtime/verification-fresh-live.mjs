import {Buffer} from 'node:buffer';
import {withMikeGitHubInstallation,verifyMikeProductionGuards} from './mike-github-identity.mjs';
import {freshVerificationGitHub} from './verification-fresh-github.mjs';
import {makeFreshVerificationRequest} from './verification-fresh-request.mjs';
import {publishFreshVerificationRequest} from './verification-fresh-publisher.mjs';

const REPO='/repos/AlphaActivities/aksarbenlocksmiths';
const BRANCH='dev/development-engine-v2-results';
const WORKFLOW='.github/workflows/alpha-v2-verification-acceptance.yml';
// Audit the exact independent workflow source before enabling a publisher.
// Changing this source requires a new reviewed release of the private executor.
const PINNED_WORKFLOW_BLOB='62255fc0382392d7e9ba10ea66247fc4a0a9c07f';
const SHA=/^[a-f0-9]{40}$/;
const REQUEST_PATH='tools/development-engine-v2/qa/verification-request.json';

async function readText(request,path,ref){
 if(!SHA.test(ref??''))throw Error('Unpinned GitHub content revision');
 const file=await request(REPO+'/contents/'+path+'?ref='+ref);
 if(file?.type!=='file'||file.encoding!=='base64'||!SHA.test(file.sha??''))
  throw Error('Untrusted GitHub source response');
 return {sha:file.sha,path,content:Buffer.from(file.content,'base64').toString('utf8')};
}
export function freshVerificationTransport(request,approved,verifyGuards){
 const readWorkflow=async sha=>{
  const file=await readText(request,WORKFLOW,sha);
  if(file.sha!==PINNED_WORKFLOW_BLOB)throw Error('Fresh workflow not independently pinned');
  return file;
 };
 const adapter=freshVerificationGitHub({
  approved,
  approvedWorkflowBlob:PINNED_WORKFLOW_BLOB,
  readWorkflow,
  readRequest:async sha=>JSON.parse((await readText(request,REQUEST_PATH,sha)).content),
  readRun:id=>request(REPO+'/actions/runs/'+id),
  readJobs:id=>request(REPO+'/actions/runs/'+id+'/jobs?per_page=100'),
  publish:async envelope=>{
   const head=await request(REPO+'/git/ref/heads/'+BRANCH);
   if(head?.ref!=='refs/heads/'+BRANCH||!SHA.test(head.object?.sha??''))
    throw Error('Invalid quarantine head for verification');
   await readWorkflow(head.object.sha);
   return publishFreshVerificationRequest({approved,envelope,request,verifyGuards});
  }
 });
 return {
  async source(position){
   const base=approved.tasks[position-1]?.execution?.base;
   if(!SHA.test(base??''))throw Error('Verification source not approved');
   const commit=await request(REPO+'/git/commits/'+base);
   if(commit?.sha!==base)throw Error('Pinned verification source unavailable');
   return {sha:base};
  },
  async submit(position,nonce){
   const envelope=makeFreshVerificationRequest(approved,position,nonce);
   return adapter.submit(envelope);
  },
  async poll(submission){
   const {sha,request:envelope}=submission??{};
   if(!SHA.test(sha??''))throw Error('Missing pinned verification request');
   // Never take a batch, source, or scenario from the untrusted polling caller.
   const pinned=JSON.parse((await readText(request,REQUEST_PATH,sha)).content);
   if(JSON.stringify(pinned)!==JSON.stringify(envelope))throw Error('Verification poll request mismatch');
   const list=await request(REPO+'/actions/runs?head_sha='+sha+'&event=push&per_page=100');
   if(!Array.isArray(list?.workflow_runs))throw Error('GitHub run listing unavailable');
   const matches=list.workflow_runs.filter(run=>run.head_sha===sha&&
    run.head_branch===BRANCH&&run.path===WORKFLOW);
   if(matches.length===0)return {state:'pending'};
   if(matches.length!==1)throw Error('Ambiguous fresh verification run');
   const run=matches[0];
   if(run.status!=='completed')return {state:'pending'};
   if(run.conclusion!=='success')return {state:'failed'};
   return adapter.verify({sha,request:envelope,runId:run.id});
  }
 };
}
function randomNonce(){
 const bytes=new Uint8Array(16);crypto.getRandomValues(bytes);
 return Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
}
export function scopedFreshVerification(env,approved,reviewed){
 return {
  source:position=>withMikeGitHubInstallation(env,request=>
   freshVerificationTransport(request,approved,()=>verifyMikeProductionGuards(request,env.GITHUB_APP_ID,reviewed)).source(position)),
  submit:position=>withMikeGitHubInstallation(env,request=>
   freshVerificationTransport(request,approved,()=>verifyMikeProductionGuards(request,env.GITHUB_APP_ID,reviewed)).submit(position,randomNonce())),
  poll:submission=>withMikeGitHubInstallation(env,request=>
   freshVerificationTransport(request,approved,()=>verifyMikeProductionGuards(request,env.GITHUB_APP_ID,reviewed)).poll(submission))
 };
}
