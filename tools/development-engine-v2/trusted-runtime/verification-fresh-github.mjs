import {validateFreshVerificationRequest} from './verification-fresh-request.mjs';
const SHA=/^[a-f0-9]{40}$/;
const REPO='AlphaActivities/aksarbenlocksmiths';
const BRANCH='dev/development-engine-v2-results';
const WORKFLOW='.github/workflows/alpha-v2-verification-acceptance.yml';
const REQUIRED_STEPS=['Authorize independently registered verification request','Build pinned isolated preview','Run approved notification scenario'];
const canonical=x=>JSON.stringify(Object.fromEntries(Object.entries(x).sort(([a],[b])=>a.localeCompare(b))));
// A fresh run is evidence only when tied to its own immutable GitHub request commit.
// Ports must use authenticated GitHub API operations and trusted signed approvals.
export function freshVerificationGitHub({approved,publish,readRequest,readRun,readJobs,readWorkflow,approvedWorkflowBlob}){
 if(!SHA.test(approvedWorkflowBlob??'')||[publish,readRequest,readRun,readJobs,readWorkflow].some(x=>typeof x!=='function'))throw Error('Missing authenticated GitHub acceptance port');
 return {
  async submit(request){
   validateFreshVerificationRequest(request,approved);
   const response=await publish(request);
   if(!SHA.test(response?.sha??''))throw Error('Missing pinned verification request commit');
   const pinned=await readRequest(response.sha);
   if(canonical(pinned)!==canonical(request))throw Error('Verification request changed after submission');
   return {sha:response.sha,request};
  },
  async verify({sha,request,runId}){
   validateFreshVerificationRequest(request,approved);
   if(!SHA.test(sha??'')||!Number.isSafeInteger(runId)||runId<1)throw Error('Invalid verification evidence identifier');
   const pinned=await readRequest(sha);
   if(canonical(pinned)!==canonical(request))throw Error('Pinned verification request mismatch');
   const run=await readRun(runId);
   if(run?.id!==runId||run.head_sha!==sha||run.head_branch!==BRANCH||run.path!==WORKFLOW||
      run.repository?.full_name!==REPO||run.event!=='push'||run.status!=='completed'||run.conclusion!=='success')
     throw Error('Fresh verification run identity mismatch');
   const source=await readWorkflow(sha,WORKFLOW);
   if(source?.sha!==approvedWorkflowBlob||source?.path!==WORKFLOW)throw Error('Unapproved fresh verification workflow code');
   const jobs=await readJobs(runId);
   if(!Array.isArray(jobs?.jobs)||jobs.total_count!==1)throw Error('Unexpected fresh verification job count');
   const job=jobs.jobs[0];
   if(job.name!=='verification'||job.status!=='completed'||job.conclusion!=='success'||
      REQUIRED_STEPS.some(name=>!job.steps?.some(s=>s.name===name&&s.status==='completed'&&s.conclusion==='success')))
     throw Error('Fresh verification steps incomplete');
   return {state:'passed',receipt:{...request,sha,runId,state:'passed',repository:REPO,branch:BRANCH,workflow:WORKFLOW,headSha:sha,event:'push',status:'completed',conclusion:'success',candidateBase:request.base,passedSuites:[request.suite],widths:[390,820,1440]}};
  }
 };
}
