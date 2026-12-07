import {withMikeGitHubInstallation} from './mike-github-identity.mjs';
const repo='/repos/AlphaActivities/aksarbenlocksmiths';
const base='d2486b2cd3b26e17419c1e59a21d6b9cbe0398b4';
const head='ff4cec9a5924ee10f4d66997ab22ffdaa0299b83';
const runId=47814107875;
const branch='review/alpha-v2-verification-route';
const workflow='.github/workflows/alpha-v2-verification-recovery.yml';
// Fixed historical recovery evidence only. Not a fresh assignment runner.
export function recoveryEvidenceReader(request){
 return async(id,req)=>{
 if(id!==runId||req.base!==base)throw Error('Unapproved recovery evidence');
 const run=await request(repo+'/actions/runs/'+id);
 if(run.id!==id||run.head_sha!==head||run.head_branch!==branch||run.path!==workflow||run.repository?.full_name!=='AlphaActivities/aksarbenlocksmiths'||run.event!=='push'||run.status!=='completed'||run.conclusion!=='success')throw Error('Recovery run identity mismatch');
 const jobs=await request(repo+'/actions/runs/'+id+'/jobs');
 const job=jobs.jobs?.find(j=>j.name==='verification'&&j.conclusion==='success');
 for(const name of ['Run verification contract tests','Build existing preview source','Run recovered acceptance without application publication'])if(!job?.steps?.some(s=>s.name===name&&s.conclusion==='success'))throw Error('Missing recovery test evidence');
 return {runId:id,base,headSha:head,repository:run.repository.full_name,branch,workflow,status:run.status,conclusion:run.conclusion};
 };
}
export function scopedRecoveryEvidence(env,id,req){return withMikeGitHubInstallation(env,request=>recoveryEvidenceReader(request)(id,req));}
