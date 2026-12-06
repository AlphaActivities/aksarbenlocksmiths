import {verifyStandingAuthorization} from '../standing-preview-policy.mjs';

// Public source is untrusted; the Ed25519 signature and pinned permanent
// signer fingerprint are the authority, not the downloaded JSON.
const base='https://raw.githubusercontent.com/AlphaActivities/alpha-v2-independent-signer/main/policies/';
export async function readProtectedStandingJson(name,fetcher=fetch){
 if(!['mike-private-preview-v1.signed.json','revocations.json'].includes(name))throw Error('Standing policy path rejected');
 const response=await fetcher(base+name,{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(10000)});
 if(!response?.ok||response.status!==200)throw Error('Standing policy registry unavailable');
 const body=await response.text();
 if(body.length>16000)throw Error('Standing registry response too large');
 return JSON.parse(body);
}
export async function approvedStandingManifest({manifest,publicKey,now=new Date(),read=readProtectedStandingJson}){
 if(!publicKey)throw Error('Permanent public verification key absent');
 const [entry,revocationLedger]=await Promise.all([
  read('mike-private-preview-v1.signed.json'),
  read('revocations.json')
 ]);
 verifyStandingAuthorization({entry,publicKey,revocationLedger,manifest,now});
 return manifest;
}
