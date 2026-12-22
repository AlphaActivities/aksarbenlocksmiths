// Read-only trusted GitHub adapter for the single-owner policy verifier.
import {makeMikeProtectedSignerReaders} from './mike-protected-signer-source.review.mjs';
const signer='AlphaActivities/alpha-v2-independent-signer',engine='AlphaActivities/aksarbenlocksmiths',ownerId=208182325;
const required=new Map([[450373096,['compile']],[443701406,['verify']],[456844118,['recovery-contract','capacity-ledger']],[456932057,['integrated']],[456850208,['review']],[456878365,['concurrency']],[459800496,['integrated-launch-contract','direct-postgresql-resume']],[456974232,['ledger']]]);
const fail=msg=>{throw Error(msg);};
const positive=x=>Number.isSafeInteger(x)&&x>0;
export function makeStandingOwnerGitHubReaders({fetchAuthenticated}){
 if(typeof fetchAuthenticated!=='function')fail('Trusted authenticated reader required');
 const base=makeMikeProtectedSignerReaders({fetchAuthenticated});
 async function get(repo,path){
  const res=await fetchAuthenticated('https://api.github.com/repos/'+repo+path,{method:'GET',headers:{Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','Cache-Control':'no-store'},redirect:'error'});
  if(!res?.ok)fail('GitHub read unavailable');
  return res.json();
 }
 async function run(repo,id){
  if(!positive(id))fail('Invalid run ID');
  const r=await get(repo,'/actions/runs/'+id);
  if(r?.id!==id||r.repository?.full_name!==repo||r.run_attempt!==1||r.status!=='completed'||r.conclusion!=='success')fail('Exact completed first attempt required');
  return r;
 }
 async function jobs(repo,id,names){
  const j=await get(repo,'/actions/runs/'+id+'/attempts/1/jobs?per_page=100');
  if(!Array.isArray(j?.jobs)||j.total_count!==names.length||j.jobs.length!==names.length)fail('Unexpected workflow jobs');
  const times=names.map(name=>{
   const match=j.jobs.filter(x=>x.name===name&&x.run_id===id&&x.status==='completed'&&x.conclusion==='success');
   if(match.length!==1)fail('Required job missing or failed');
   const t=Date.parse(match[0].completed_at);if(!positive(t))fail('Missing job completion time');return t;
  });
  return Math.max(...times);
 }
 async function readWorkflowRun(id){
  const r=await run(engine,id),names=required.get(r.workflow_id);
  if(!names||!['pull_request','push'].includes(r.event)||!(/^[a-f0-9]{40}$/.test(r.head_sha)))fail('Unrecognized engine workflow');
  const completedAt=await jobs(engine,id,names);
  return {repository:engine,runId:id,workflowId:r.workflow_id,event:r.event,headSha:r.head_sha,status:r.status,conclusion:r.conclusion,completedAt};
 }
 async function readProtectedApproval(id){
  const r=await run(signer,id);
  if(r.event!=='workflow_dispatch'||r.head_branch!=='main'||r.actor?.id!==ownerId||r.triggering_actor?.id!==ownerId||!positive(r.workflow_id))fail('Exact owner dispatch required');
  await jobs(signer,id,['preflight','sign','prepare-publication']);
  const h=await get(signer,'/actions/runs/'+id+'/approvals');
  if(!Array.isArray(h))fail('Missing review history');
  const match=h.filter(x=>x?.environments?.some(e=>e.name==='alpha-v2-signing'));
  if(match.length!==1||match[0].state!=='approved'||match[0].user?.id!==ownerId||typeof match[0].comment!=='string')fail('Exact protected owner approval required');
  return {repository:signer,runId:id,workflowId:r.workflow_id,event:r.event,ref:'refs/heads/main',environment:'alpha-v2-signing',state:'approved',reviewerId:ownerId,conclusion:r.conclusion,comment:match[0].comment,preflightConclusion:'success',signConclusion:'success'};
 }
 async function readOwnerEnvelopeAt(commit){
  if(!/^[a-f0-9]{40}$/.test(commit))fail('Invalid signer head');
  const path='policies/mike-owner-policy-v2.signed.json';
  const body=await get(signer,'/contents/'+path+'?ref='+commit);
  if(body?.path!==path||body.type!=='file'||body.encoding!=='base64'||typeof body.content!=='string'||body.content.length>32000)fail('Missing pinned owner policy artifact');
  const b64=body.content.replace(/\s/g,'');
  const bytes=Buffer.from(b64,'base64');
  if(bytes.toString('base64')!==b64)fail('Invalid owner policy encoding');
  return JSON.parse(bytes.toString('utf8'));
 }
 return Object.freeze({readSignerHead:base.readSignerHead,readRevocationsAt:base.readRevocationsAt,readOwnerEnvelopeAt,readProtectedApproval,readWorkflowRun});
}
