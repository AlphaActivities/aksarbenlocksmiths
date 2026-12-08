import {requireCandidatePaths} from '../batch002-path-policy.mjs';
import {pilotCandidateDigest} from './pilot-ci-adapter.mjs';
import {validateIntake} from '../dynamic-intake.mjs';
const sha=/^[a-f0-9]{40}$/;
export async function validateDynamicEnvelope(envelope,approved){
 validateIntake(approved,approved);
 const task=approved.tasks[envelope?.position-1];
 const entries=Object.entries(envelope?.files??{});
 if(envelope?.kind!=='alpha-v2-dynamic-test'||envelope.batchId!==approved.batchId||envelope.client!==approved.client||!Number.isInteger(envelope.position)||!task||!sha.test(envelope.base??'')||!entries.length||entries.some(([p,v])=>typeof v!=='string'||!v.trim()||v.length>64000)||envelope.digest!==await pilotCandidateDigest(envelope.files))throw Error('Invalid dynamic test envelope');
 requireCandidatePaths(approved,envelope.position,entries.map(([path])=>path));
 return envelope;
}
// The caller must retrieve the envelope and run from authenticated GitHub APIs.
export async function verifyDynamicAcceptance({envelope,approved,requestSha,status,run,workflowPath,branch}){
 await validateDynamicEnvelope(envelope,approved);
 const context=approved?.batchId==='002'?'alpha-v2/batch002-browser':'alpha-v2/dynamic-browser';
 const url='https://github.com/AlphaActivities/aksarbenlocksmiths/actions/runs/'+run?.id;
 if(!sha.test(requestSha)||status?.context!==context||status.creator?.login!=='github-actions[bot]'||status.state!=='success'||status.target_url!==url||status.description!==('Batch '+envelope.batchId+' position '+envelope.position+' passed')||!Number.isSafeInteger(run?.id)||run.id<1||run.head_sha!==requestSha||run.head_branch!==branch||run.path!==workflowPath||run.event!=='push'||run.status!=='completed'||run.conclusion!=='success'||run.repository?.full_name!=='AlphaActivities/aksarbenlocksmiths')throw Error('Dynamic acceptance identity mismatch');
 return {passed:true,base:envelope.base,position:envelope.position,digest:envelope.digest,sha:requestSha,runId:run.id,widths:[390,820,1440],notificationsPassed:true,evidence:url};
}
