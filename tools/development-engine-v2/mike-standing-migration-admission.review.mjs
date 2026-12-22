// Read-only admission for the exact two-file Mike 8019 storage bundle.
// Trusted fetch is provisioned by reviewed infrastructure, never by a request.
// No SQL executor, provider mutation, capture or execution permission exists here.
import {createHash} from 'node:crypto';
import {makeStandingOwnerAuthorizationReview,protectedSignerFingerprint} from './mike-standing-owner-authorization.review.mjs';
import {makeStandingOwnerGitHubReaders} from './mike-standing-owner-github-readers.review.mjs';

const repository='AlphaActivities/aksarbenlocksmiths';
export const standingMigrationReview=Object.freeze({
 reviewedCommit:'8b3edc77426fd201f240b6bf8097d1817c27b783',
 migrationDigest:'6b8ba1395355b200c537e2502645f012fde0247a55a6fc2c17bab2d1d073d0d4',
 signerWorkflowId:464110953,
 paths:Object.freeze([
  'tools/development-engine-v2/command-center/mike-fresh-baseline-storage.review.sql',
  'tools/development-engine-v2/command-center/mike-fresh-baseline-bucket.review.sql'
 ])
});
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const fail=message=>{throw Error(message);};
const digest=files=>hash(JSON.stringify(files.map(({path,sha256})=>({path,sha256}))));

export function makeStandingMikeMigrationAdmission({fetchAuthenticated}){
 if(typeof fetchAuthenticated!=='function')fail('Trusted authenticated GitHub transport required');
 const {reviewedCommit,migrationDigest,signerWorkflowId,paths}=standingMigrationReview;
 const trustedGET=(url,options)=>fetchAuthenticated(url,{...options,method:'GET',redirect:'error',cache:'no-store'});
 const readers=makeStandingOwnerGitHubReaders({fetchAuthenticated:trustedGET});
 const verifyOwner=makeStandingOwnerAuthorizationReview({
  ...readers, trustedSignerFingerprint:protectedSignerFingerprint,reviewedCommit,migrationDigest,signerWorkflowId
 });
 async function readBundle(){
  const files=await Promise.all(paths.map(async path=>{
   const response=await trustedGET('https://api.github.com/repos/'+repository+'/contents/'+path+'?ref='+reviewedCommit,{
    method:'GET',headers:{Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','Cache-Control':'no-store'},redirect:'error'
   });
   if(response?.ok!==true)fail('Reviewed migration source unavailable');
   const file=await response.json();
   if(file?.path!==path||file.type!=='file'||file.encoding!=='base64'||typeof file.content!=='string'||file.content.length>140000)fail('Unexpected reviewed migration file');
   const encoded=file.content.replace(/\s/g,'');
   const bytes=Buffer.from(encoded,'base64');
   if(bytes.length===0||bytes.length>100000||bytes.toString('base64')!==encoded)fail('Invalid reviewed migration bytes');
   return Object.freeze({path,sha256:hash(bytes),byteLength:bytes.length});
  }));
  if(digest(files)!==migrationDigest)fail('Exact reviewed migration digest mismatch');
  return Object.freeze(files);
 }
 return async function reviewAdmission(...args){
  if(args.length)fail('Admission does not accept caller scope or approval');
  // Resolve the pinned bundle before checking the standing decision. The verifier
  // then re-reads signer head after revocation, protected approval and nine CI checks.
  const files=await readBundle();
  const owner=await verifyOwner();
  return Object.freeze({
   kind:'mike-8019-standing-migration-review',
   bundleVerified:true, ownerAuthorized:owner.ownerAuthorized,
   machineVerificationPassed:owner.machineVerificationPassed,
   independentHumanReview:owner.independentHumanReview,
   freshBaselineApproved:owner.freshBaselineApproved,
   historicalProvenanceVerified:false,validUntilRevoked:true,
   approvalId:owner.approvalId,signerHead:owner.signerHead,reviewedCommit,migrationDigest,
   files,scope:'mike-private-staging',assignmentId:'8019',additionalSpendCents:0,
   migrationApplied:false,migrationExecutionAuthorized:false,executionAuthorized:false
  });
 };
}
