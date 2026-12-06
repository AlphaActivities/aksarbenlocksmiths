import {verifyStandingAuthorization} from './standing-preview-policy.mjs';
import {validateDynamicEnvelope} from './trusted-runtime/dynamic-ci-adapter.mjs';

// This is an INDEPENDENT browser verifier. It never trusts a caller-provided
// signing key or permission grant. The PEM below is a pinned PUBLIC key only.
const PERMANENT_SIGNER_PUBLIC_KEY='-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAXVmmPdq2M4jvCSwxrlRSImH8oFbZKh8sgRoO7Fvp8XE=\n-----END PUBLIC KEY-----\n';
const registry='https://raw.githubusercontent.com/AlphaActivities/alpha-v2-independent-signer/main/policies/';
export async function readStandingPolicy(name,fetcher=fetch){
 if(!['mike-private-preview-v1.signed.json','revocations.json'].includes(name))throw Error('Unrecognized standing registry entry');
 const response=await fetcher(registry+name,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
 if(!response?.ok||response.status!==200)throw Error('Independent standing policy unavailable');
 const body=await response.text();
 if(typeof body!=='string'||body.length>16000)throw Error('Independent standing policy oversized');
 return JSON.parse(body);
}
export async function verifyStandingBrowserCandidate(candidate,{read=readStandingPolicy,now=new Date()}={}){
 const manifest=candidate?.standingManifest;
 if(!manifest||candidate?.batchId!==manifest.batchId||!Array.isArray(manifest.tasks)||manifest.tasks.length<1)throw Error('Missing standing assignment');
 const [entry,revocationLedger]=await Promise.all([
  read('mike-private-preview-v1.signed.json'),read('revocations.json')
 ]);
 verifyStandingAuthorization({entry,publicKey:PERMANENT_SIGNER_PUBLIC_KEY,revocationLedger,manifest,now});
 await validateDynamicEnvelope(candidate,manifest);
 const task=manifest.tasks[candidate.position-1];
 if(!task||candidate.base!==task.execution?.base)throw Error('Standing candidate base mismatch');
 const expected=task.execution?.mode==='scoped-ai-multi'
   ?task.execution.targets.map(t=>t.path)
   :task.execution.edits.map(e=>e.path);
 if(candidate.files==null||Object.keys(candidate.files).length!==expected.length||expected.some(p=>!Object.hasOwn(candidate.files,p)))throw Error('Standing candidate file scope mismatch');
 return {manifest,base:task.execution.base,standing:true};
}
