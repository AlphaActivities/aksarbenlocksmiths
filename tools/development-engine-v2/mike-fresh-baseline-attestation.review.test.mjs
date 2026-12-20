import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {makeFreshBaselineAttestationVerifier} from './mike-fresh-baseline-attestation.review.mjs';
const {publicKey,privateKey}=generateKeyPairSync('ed25519');
const manifest='82c04237483c2e89478310e3517e2cfc4ab3d7c7e4bf38b46b5d1c802251c43c';
const t=1800000000000;
function fixture(){
 const captures=[390,820,1440].map(width=>({width,height:1000,bytes:100,sha256:'a'.repeat(64),pixelDigest:'b'.repeat(64),capturedAt:t-1000}));
 const a={kind:'mike-fresh-baseline-review-v1',assignmentId:'8019',manifest,instance:'alpha-v2-8019-'+manifest,scope:'mike-private-staging',productionAllowed:false,additionalSpendCents:0,attestationId:'c'.repeat(64),fixtureId:'mike-synthetic-baseline-v1',baselineCommit:'5881856e33b53e849c36d0ba1b9c598ed49f4388',baselineVersion:'299e989c-7101-4cc1-821a-489c1d0f9954',issuedAt:t-500,expiresAt:t+500,captures};
 const inspection={assignmentId:a.assignmentId,baselineCommit:a.baselineCommit,baselineVersion:a.baselineVersion,provenance:'fresh-baseline-review-only',executionAuthorized:false,historicalProvenanceVerified:false,captures:structuredClone(captures)};
 return {a,inspection};
}
function envelope(a,inspection,key=privateKey){const payload=JSON.stringify(a);return {payload,inspection,signature:sign(null,Buffer.from(payload),key).toString('base64')};}
function verifier(readRevocations=async()=>[],now=()=>t){return makeFreshBaselineAttestationVerifier({trustedPublicKey:publicKey.export({type:'spki',format:'pem'}),readRevocations,now});}
test('trusted signature remains review only',async()=>{const {a,inspection}=fixture();const r=await verifier()(envelope(a,inspection));assert.equal(r.signatureVerified,true);assert.equal(r.executionAuthorized,false);assert.equal(r.historicalProvenanceVerified,false);assert.equal(r.independentPolicyApprovalRequired,true);});
test('untrusted signer rejected',async()=>{const {a,inspection}=fixture();await assert.rejects(verifier()(envelope(a,inspection,generateKeyPairSync('ed25519').privateKey)),/signature/);});
for(const [field,value] of [['assignmentId','8020'],['manifest','d'.repeat(64)],['productionAllowed',true],['additionalSpendCents',1],['fixtureId','other'],['baselineVersion','other']]){
 test('reject altered '+field,async()=>{const {a,inspection}=fixture();a[field]=value;await assert.rejects(verifier()(envelope(a,inspection)),/scope/);});
}
test('expired attestation rejected',async()=>{const {a,inspection}=fixture();a.expiresAt=t;await assert.rejects(verifier()(envelope(a,inspection)),/lifetime/);});
test('revoked attestation rejected',async()=>{const {a,inspection}=fixture();await assert.rejects(verifier(async()=>[a.attestationId])(envelope(a,inspection)),/Revoked/);});
test('revocation service failure rejects',async()=>{const {a,inspection}=fixture();await assert.rejects(verifier(async()=>{throw Error('offline');})(envelope(a,inspection)),/offline/);});
test('expiry during revocation lookup rejects',async()=>{const {a,inspection}=fixture();let n=0;await assert.rejects(verifier(async()=>[],()=>++n===1?t:t+1000)(envelope(a,inspection)),/lifetime/);});
test('altered pixel digest rejected',async()=>{const {a,inspection}=fixture();inspection.captures[0].pixelDigest='d'.repeat(64);await assert.rejects(verifier()(envelope(a,inspection)),/Capture mismatch/);});
test('duplicate viewport rejected',async()=>{const {a,inspection}=fixture();a.captures[1]=a.captures[0];await assert.rejects(verifier()(envelope(a,inspection)),/Capture mismatch/);});
