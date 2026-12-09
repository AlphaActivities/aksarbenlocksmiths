import {Buffer} from 'node:buffer';
import {pilotCandidateDigest} from './pilot-ci-adapter.mjs';
import v4 from '../requests/overnight-0800-v4-registration.review.json' with {type:'json'};
import fixture from '../requests/overnight-0800-disabled-registration.review.json' with {type:'json'};
import {prepareOvernight0800Candidate} from './overnight-0800-candidate.mjs';

export const overnight0800Registration=Object.freeze({
 batchId:'0800',manifestDigest:'940b7695ffa0d1ce3bc83b451035c8a34292b92d38e8889683dbee7309c705d7',
 approvalCommit:fixture.signerPublicationCommit,registrationVerified:true,taskCount:1,firstAssignmentId:8018,
 sourceCommit:fixture.sourceCommit,sourceRef:fixture.sourceRef,allowedPaths:Object.freeze(fixture.allowedFiles)
});
const repo='AlphaActivities/aksarbenlocksmiths';
export const overnightBrowserBranch='dev/development-engine-v2-results';
export const overnightBrowserWorkflow='.github/workflows/alpha-v2-overnight-browser.yml';
export const overnightCandidatePath='tools/development-engine-v2/qa/overnight-candidate.json';
export const overnightBrowserContext='alpha-v2/overnight-v3-candidate';
const SHA=/^[a-f0-9]{40}$/;
const DIGEST=/^[a-f0-9]{64}$/;
const keys=(value,expected)=>value&&typeof value==='object'&&!Array.isArray(value)&&
 Object.keys(value).sort().join('|')===expected.split('|').sort().join('|');

export function overnight0800Envelope({base,digest,candidate}) {
 return {kind:'alpha-v2-overnight-v3-candidate',batchId:'0800',assignmentId:'8018',
  position:1,manifestDigest:overnight0800Registration.manifestDigest,base,digest,files:candidate};
}

export async function validateOvernight0800Envelope({envelope,registration,grant,files,now}) {
 const exact=await prepareOvernight0800Candidate({registration,grant,files,now});
 const expected=overnight0800Envelope(exact);
 const [path]=registration.allowedPaths;
 if(!keys(envelope,'kind|batchId|assignmentId|position|manifestDigest|base|digest|files')||
    Object.entries(expected).some(([k,v])=>k!=='files'&&envelope[k]!==v)||
    !keys(envelope.files,path)||envelope.files[path]!==expected.files[path])
  throw Error('Independent 8018 browser candidate mismatch');
 return exact;
}

const v3Policy=Object.freeze({
 base:overnight0800Registration.sourceCommit,context:overnightBrowserContext,
 workflow:overnightBrowserWorkflow,path:overnightCandidatePath,envelope:overnight0800Envelope,
 description:'Overnight v3 batch 0800 assignment 8018 position 1 passed'
});
export const overnightV4CandidatePath='tools/development-engine-v2/qa/overnight-v4-candidate.json';
export const overnightV4BrowserWorkflow='.github/workflows/alpha-v2-overnight-v4-browser.yml';
export function overnightV4Envelope({base,digest,candidate}) {
 return {kind:'alpha-v2-overnight-v4-candidate',batchId:'0800',assignmentId:'8018',
  position:1,manifestDigest:v4.manifestDigest,base,digest,files:candidate};
}
const v4Policy=Object.freeze({
 base:v4.sourceCommit,context:'alpha-v2/overnight-v4-candidate',workflow:overnightV4BrowserWorkflow,
 path:overnightV4CandidatePath,envelope:overnightV4Envelope,
 description:'Overnight v4 batch 0800 assignment 8018 position 1 passed'
});
export function validateOvernightBrowserReceipt(args) {
 return validateReceipt(args,v3Policy);
}
function validateReceipt({candidate,commit,status,run},policy) {
 if(!SHA.test(commit??'')||candidate?.base!==policy.base||
    !DIGEST.test(candidate.digest??''))
  throw Error('Untrusted overnight candidate receipt input');
 if(status?.context!==policy.context||status.creator?.login!=='github-actions[bot]'||
    status.state!=='success'||status.description!==policy.description)
  throw Error('Independent overnight candidate acceptance missing');
 const id=Number(/^https:\/\/github\.com\/AlphaActivities\/aksarbenlocksmiths\/actions\/runs\/([1-9][0-9]*)$/
  .exec(status.target_url??'')?.[1]);
 if(!Number.isSafeInteger(id)||run?.id!==id||run.head_sha!==commit||
    run.head_branch!==overnightBrowserBranch||run.path!==policy.workflow||
    run.event!=='push'||run.status!=='completed'||run.conclusion!=='success'||
    run.repository?.full_name!==repo)
  throw Error('Independent overnight candidate workflow identity mismatch');
 return {passed:true,sha:commit,base:candidate.base,digest:candidate.digest,position:1,runId:id};
}


export function readOvernightBrowserReceipt(args) {
 return readReceipt(args,v3Policy);
}
export function readOvernightV4BrowserReceipt(args) {
 return readReceipt(args,v4Policy);
}
async function readReceipt({request,candidate,commit},policy) {
 if(typeof request!=='function'||!SHA.test(commit??'')||
    candidate?.base!==policy.base||!DIGEST.test(candidate.digest??''))
  throw Error('Untrusted overnight receipt request');
 const api='/repos/'+repo;
 const statuses=await request(api+'/commits/'+commit+'/statuses?per_page=50');
 if(!Array.isArray(statuses))throw Error('Invalid overnight acceptance status response');
 const status=statuses.find(value=>value.context===policy.context&&
  value.creator?.login==='github-actions[bot]');
 if(!status||status.state==='pending')return {state:'pending'};
 if(status.state!=='success')return {state:'failed'};
 const url=/^https:\/\/github\.com\/AlphaActivities\/aksarbenlocksmiths\/actions\/runs\/([1-9][0-9]*)$/
  .exec(status.target_url??'');
 if(!url||!Number.isSafeInteger(Number(url[1])))throw Error('Invalid overnight workflow run URL');
 const run=await request(api+'/actions/runs/'+url[1]);
 if(run.status!=='completed')return {state:'pending'};
 const receipt=validateReceipt({candidate,commit,status,run},policy);
 const file=await request(api+'/contents/'+policy.path+'?ref='+commit);
 if(file?.type!=='file'||file.encoding!=='base64'||typeof file.content!=='string'||
    file.content.length>1600000)throw Error('Exact overnight request unavailable');
 const saved=JSON.parse(Buffer.from(file.content,'base64').toString('utf8'));
 const expected=policy.envelope(candidate);
 if(!keys(saved,'kind|batchId|assignmentId|position|manifestDigest|base|digest|files')||
    Object.entries(expected).some(([key,value])=>key!=='files'&&saved[key]!==value)||
    !keys(saved.files,'src/admin/admin.css')||typeof saved.files['src/admin/admin.css']!=='string'||
    await pilotCandidateDigest(saved.files)!==candidate.digest)
  throw Error('Accepted overnight request differs from the exact candidate');
 return policy===v4Policy
  ? {state:'passed',receipt,candidateFiles:saved.files}
  : {state:'passed',receipt};
}
