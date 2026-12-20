// Isolated review-only signature verifier. Never authorizes execution.
import { verify, createPublicKey } from 'node:crypto';
const manifest='82c04237483c2e89478310e3517e2cfc4ab3d7c7e4bf38b46b5d1c802251c43c';
const instance='alpha-v2-8019-'+manifest;
const hex=/^[a-f0-9]{64}$/;
export function makeFreshBaselineAttestationVerifier({trustedPublicKey,readRevocations,now=Date.now}){
 const key=createPublicKey(trustedPublicKey);
 if(key.asymmetricKeyType!=='ed25519'||typeof readRevocations!=='function')throw new Error('Independent trust configuration required');
 return async ({inspection,payload,signature})=>{
  if(typeof payload!=='string'||Buffer.byteLength(payload)>16384||typeof signature!=='string'||!/^[A-Za-z0-9+/]{86}==$/.test(signature)||!verify(null,Buffer.from(payload),key,Buffer.from(signature,'base64')))throw new Error('Invalid attestation signature');
  const a=JSON.parse(payload);
  const check=()=>{
   const t=now();
   if(!Number.isSafeInteger(t)||!Number.isSafeInteger(a.issuedAt)||!Number.isSafeInteger(a.expiresAt)||a.issuedAt>t||a.expiresAt<=t||a.expiresAt-a.issuedAt>86400000)throw new Error('Invalid attestation lifetime');
  };
  check();
  if(a.kind!=='mike-fresh-baseline-review-v1'||a.assignmentId!=='8019'||a.manifest!==manifest||a.instance!==instance||a.scope!=='mike-private-staging'||a.productionAllowed!==false||a.additionalSpendCents!==0||!hex.test(a.attestationId)||a.fixtureId!=='mike-synthetic-baseline-v1'||a.baselineCommit!=='5881856e33b53e849c36d0ba1b9c598ed49f4388'||a.baselineVersion!=='299e989c-7101-4cc1-821a-489c1d0f9954')throw new Error('Invalid attestation scope');
  if(inspection?.provenance!=='fresh-baseline-review-only'||inspection.assignmentId!==a.assignmentId||inspection.baselineCommit!==a.baselineCommit||inspection.baselineVersion!==a.baselineVersion||inspection.executionAuthorized!==false||inspection.historicalProvenanceVerified!==false||!Array.isArray(a.captures)||a.captures.length!==3||inspection.captures?.length!==3)throw new Error('Invalid inspection');
  for(const [i,width] of [390,820,1440].entries()){
   const c=a.captures[i],b=inspection.captures[i];
   if(!c||!b||c.width!==width||b.width!==width||!hex.test(c.sha256)||!hex.test(c.pixelDigest)||!Number.isSafeInteger(c.capturedAt)||c.capturedAt>a.issuedAt||c.capturedAt<a.issuedAt-86400000||!Number.isSafeInteger(c.height)||c.height<1||!Number.isSafeInteger(c.bytes)||c.bytes<24||c.bytes>16000000||['height','bytes','sha256','pixelDigest'].some(k=>c[k]!==b[k]))throw new Error('Capture mismatch');
  }
  const revoked=await readRevocations();
  if(!Array.isArray(revoked)||revoked.some(x=>typeof x!=='string'||!hex.test(x))||revoked.includes(a.attestationId))throw new Error('Revoked or unavailable attestation');
  check();
  return Object.freeze({attestationId:a.attestationId,signatureVerified:true,executionAuthorized:false,historicalProvenanceVerified:false,independentPolicyApprovalRequired:true});
 };
}
