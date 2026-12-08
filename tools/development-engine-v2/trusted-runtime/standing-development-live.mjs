import {verifyStandingDevelopmentAuthorization,EXPECTED_SIGNER_FINGERPRINT} from '../standing-development-policy.mjs';

// The independent public signer publishes only approved, signed standing grants.
// This reader never accepts a caller-selected host, filename or fallback approval.
// The signed data alone does not authorize any mutation; every execution must
// also pass the pinned Ed25519 public key and current revocation check.
const BASE='https://raw.githubusercontent.com/AlphaActivities/alpha-v2-independent-signer/main/policies/';
const FILES=new Set(['mike-private-visual-v2.signed.json','revocations.json']);
export async function readStandingDevelopmentJson(name,fetcher=fetch){
 if(!FILES.has(name))throw Error('Standing development registry path rejected');
 if(typeof fetcher!=='function')throw Error('Registry reader unavailable');
 const response=await fetcher(BASE+name,{
  redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(10000)
 });
 if(response?.ok!==true||response.status!==200)
  throw Error('Protected standing development registry unavailable');
 const body=await response.text();
 if(typeof body!=='string'||body.length>16000)
  throw Error('Protected standing registry response invalid');
 let result;
 try{result=JSON.parse(body)}catch{throw Error('Protected standing JSON invalid')}
 if(!result||typeof result!=='object'||Array.isArray(result))
  throw Error('Protected standing JSON invalid');
 return result;
}
export async function requireSignedDevelopmentManifest({
 manifest,publicKey,now=new Date(),read=readStandingDevelopmentJson,
 expectedFingerprint=EXPECTED_SIGNER_FINGERPRINT
}){
 if(!publicKey)throw Error('Permanent public signing key absent');
 if(typeof read!=='function')throw Error('Trusted standing reader missing');
 const [entry,ledger]=await Promise.all([
  read('mike-private-visual-v2.signed.json'),
  read('revocations.json')
 ]);
 return verifyStandingDevelopmentAuthorization({
  entry,publicKey,ledger,manifest,now,expectedFingerprint
 });
}
