import {Buffer} from 'node:buffer';
import {pilotCandidateDigest} from './pilot-ci-adapter.mjs';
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

export function validateOvernightBrowserReceipt({candidate,commit,status,run}) {
 if(!SHA.test(commit??'')||candidate?.base!==overnight0800Registration.sourceCommit||
    !DIGEST.test(candidate.digest??''))
  throw Error('Untrusted overnight candidate receipt input');
 if(status?.context!==overnightBrowserContext||status.creator?.login!=='github-actions[bot]'||
    status.state!=='success'||status.description!=='Overnight v3 batch 0800 assignment 8018 position 1 passed')
  throw Error('Independent overnight candidate acceptance missing');
 const id=Number(/^https:\/\/github\.com\/AlphaActivities\/aksarbenlocksmiths\/actions\/runs\/([1-9][0-9]*)$/
  .exec(status.target_url??'')?.[1]);
 if(!Number.isSafeInteger(id)||run?.id!==id||run.head_sha!==commit||
    run.head_branch!==overnightBrowserBranch||run.path!==overnightBrowserWorkflow||
    run.event!=='push'||run.status!=='completed'||run.conclusion!=='success'||
    run.repository?.full_name!==repo)
  throw Error('Independent overnight candidate workflow identity mismatch');
 return {passed:true,sha:commit,base:candidate.base,digest:candidate.digest,position:1,runId:id};
}


export async function readOvernightBrowserReceipt({request,candidate,commit}) {
 if(typeof request!=='function'||!SHA.test(commit??'')||
    candidate?.base!==overnight0800Registration.sourceCommit||!DIGEST.test(candidate.digest??''))
  throw Error('Untrusted overnight receipt request');
 const api='/repos/'+repo;
 const statuses=await request(api+'/commits/'+commit+'/statuses?per_page=50');
 if(!Array.isArray(statuses))throw Error('Invalid overnight acceptance status response');
 const status=statuses.find(value=>value.context===overnightBrowserContext&&
  value.creator?.login==='github-actions[bot]');
 if(!status||status.state==='pending')return {state:'pending'};
 if(status.state!=='success')return {state:'failed'};
 const url=/^https:\/\/github\.com\/AlphaActivities\/aksarbenlocksmiths\/actions\/runs\/([1-9][0-9]*)$/
  .exec(status.target_url??'');
 if(!url||!Number.isSafeInteger(Number(url[1])))throw Error('Invalid overnight workflow run URL');
 const run=await request(api+'/actions/runs/'+url[1]);
 if(run.status!=='completed')return {state:'pending'};
 const receipt=validateOvernightBrowserReceipt({candidate,commit,status,run});
 const file=await request(api+'/contents/'+overnightCandidatePath+'?ref='+commit);
 if(file?.type!=='file'||file.encoding!=='base64'||typeof file.content!=='string'||
    file.content.length>1600000)throw Error('Exact overnight request unavailable');
 const saved=JSON.parse(Buffer.from(file.content,'base64').toString('utf8'));
 const expected=overnight0800Envelope(candidate);
 if(!keys(saved,'kind|batchId|assignmentId|position|manifestDigest|base|digest|files')||
    Object.entries(expected).some(([key,value])=>key!=='files'&&saved[key]!==value)||
    !keys(saved.files,'src/admin/admin.css')||typeof saved.files['src/admin/admin.css']!=='string'||
    await pilotCandidateDigest(saved.files)!==candidate.digest)
  throw Error('Accepted overnight request differs from the exact candidate');
 return {state:'passed',receipt};
}
