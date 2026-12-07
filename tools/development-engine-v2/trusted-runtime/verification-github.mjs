import {withMikeGitHubInstallation} from './mike-github-identity.mjs';
import {Buffer} from 'node:buffer';
const repo='/repos/AlphaActivities/aksarbenlocksmiths';
const repoName='AlphaActivities/aksarbenlocksmiths';
const baseline='d2486b2cd3b26e17419c1e59a21d6b9cbe0398b4';
const historicalRun=47814107875;
const historicalHead='ff4cec9a5924ee10f4d66997ab22ffdaa0299b83';
const historicalWorkflowBlob='7ffc9866994fc2ae6c355331292f7658d60970fb';
const branch='review/alpha-v2-verification-route';
const workflow='.github/workflows/alpha-v2-verification-recovery.yml';
const approvedSuites=['notification-healthy','notification-pending-worker','notification-denied','notification-unsupported','notification-push-disabled'];
const widths=[390,820,1440];
const sha=/^[a-f0-9]{40}$/;
const positiveRun=x=>Number.isSafeInteger(x)&&x>0;

// The GitHub API supplies run identity and completed job steps.
// This historical fixture is restricted to synthetic batch 998.
// New assignments require a fresh registered approval and fresh run receipt.
export function verifiedRecoveryRunReader(request){
 return async(runId,expected)=>{
  if(!positiveRun(runId)||runId!==historicalRun||!expected||expected.batchId!=='998'||expected.position!==1||!sha.test(expected.base??'')||expected.base!==baseline||
     !approvedSuites.includes(expected.suite)||!Number.isInteger(expected.position)||expected.position<1||
     typeof expected.batchId!=='string')throw Error('Unapproved verification request');
  const run=await request(repo+'/actions/runs/'+runId);
  if(run.id!==runId||run.head_sha!==historicalHead||run.head_branch!==branch||
     run.path!==workflow||run.repository?.full_name!==repoName||run.event!=='push'||
     run.status!=='completed'||run.conclusion!=='success')throw Error('Recovery run identity mismatch');
  const jobs=await request(repo+'/actions/runs/'+runId+'/jobs?per_page=100');
  if(!Array.isArray(jobs.jobs)||jobs.total_count!==1)throw Error('Unexpected verification jobs');
  const job=jobs.jobs[0];
  if(job.name!=='verification'||job.status!=='completed'||job.conclusion!=='success')throw Error('Recovery job rejected');
  const required=['Run verification contract tests','Build existing preview source','Run recovered acceptance without application publication'];
  if(required.some(name=>!job.steps?.some(s=>s.name===name&&s.status==='completed'&&s.conclusion==='success')))
   throw Error('Missing recovery steps');
  // The pinned workflow exercises each approved suite on all three widths.
  // This assertion is only sound for the immutable, audited workflow source.
  // The run ID alone is never a fresh per-assignment authorization.
  const workflowFile=await request(repo+'/contents/'+workflow+'?ref='+run.head_sha);
  if(workflowFile?.type!=='file'||workflowFile?.encoding!=='base64'||workflowFile.sha!==historicalWorkflowBlob)
   throw Error('Pinned workflow unavailable');
  const body=Buffer.from(workflowFile.content,'base64').toString('utf8');
  if(!body.includes('ref: '+baseline)||
     !body.includes('for scenario in healthy pending-worker denied unsupported push-disabled; do')||
     !body.includes('assignment011-repair-acceptance.mjs .candidate 9'))
   throw Error('Pinned workflow scope mismatch');
  return {batchId:expected.batchId,position:expected.position,base:expected.base,suite:expected.suite,
   runId,state:'passed',repository:repoName,branch,workflow,headSha:run.head_sha,
   event:run.event,status:run.status,conclusion:run.conclusion,
   candidateBase:baseline,passedSuites:approvedSuites,widths};
 };
}
export function scopedRecoveryEvidence(env,id,req){
 return withMikeGitHubInstallation(env,request=>verifiedRecoveryRunReader(request)(id,req));
}
