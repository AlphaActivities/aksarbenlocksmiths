// Review-only verifier. Never opens an execution gate or accepts an unsigned owner request.
// Trust configuration and all provider readers must be provisioned outside caller control.
import {createHash, createPublicKey, verify} from 'node:crypto';
const hex64=/^[a-f0-9]{64}$/;
const hex40=/^[a-f0-9]{40}$/;
const repository='AlphaActivities/aksarbenlocksmiths';
const signerRepository='AlphaActivities/alpha-v2-independent-signer';
const ownerId=208182325;
export const protectedSignerFingerprint='5bfdd281d8f1eefb0431ac10db3c0a27ffaaa991bf20853a0e62ecae179865aa';
const requiredChecks=Object.freeze([
 [450373096,'pull_request'],[443701406,'pull_request'],[456844118,'pull_request'],
 [456932057,'pull_request'],[456850208,'pull_request'],[456878365,'pull_request'],
 [459800496,'pull_request'],[456974232,'push'],[456844118,'push']
]);
const originalManifest='82c04237483c2e89478310e3517e2cfc4ab3d7c7e4bf38b46b5d1c802251c43c';
const positiveInt=x=>Number.isSafeInteger(x)&&x>0;
const exactKeys=(obj,keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).sort().join(',')===keys.slice().sort().join(',');
const reject=msg=>{throw new Error(msg);};
const b64=(v,max)=>{if(typeof v!=='string'||v.length===0||v.length>max||v.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(v))reject('Invalid artifact encoding');const b=Buffer.from(v,'base64');if(b.toString('base64')!==v)reject('Noncanonical artifact encoding');return b;};
export function makeStandingOwnerAuthorizationReview({
 trustedSignerFingerprint=protectedSignerFingerprint, reviewedCommit, migrationDigest, signerWorkflowId,
 readSignerHead, readOwnerEnvelopeAt, readRevocationsAt, readProtectedApproval, readWorkflowRun, now=Date.now
}){
 if(!hex64.test(trustedSignerFingerprint)||!hex40.test(reviewedCommit)||!hex64.test(migrationDigest)||!positiveInt(signerWorkflowId)||
 [readSignerHead,readOwnerEnvelopeAt,readRevocationsAt,readProtectedApproval,readWorkflowRun,now].some(f=>typeof f!=='function')) reject('Missing trusted review configuration');
 return async function verifyOwnerPolicy(){
  const head=await readSignerHead();
  if(!hex40.test(head))reject('Invalid signer head');
  const [artifact,revocations]=await Promise.all([readOwnerEnvelopeAt(head),readRevocationsAt(head)]);
  if(!exactKeys(artifact,['manifest','signature','publicKeySpki']))reject('Missing signed owner policy');
  const spki=b64(artifact.publicKeySpki,512), sig=b64(artifact.signature,128), manifest=b64(artifact.manifest,24000);
  if(createHash('sha256').update(spki).digest('hex')!==trustedSignerFingerprint||sig.length!==64)reject('Untrusted signer');
  const key=createPublicKey({key:spki,format:'der',type:'spki'});
  if(key.asymmetricKeyType!=='ed25519'||!verify(null,manifest,key,sig))reject('Invalid policy signature');
  const a=JSON.parse(manifest.toString('utf8'));
  const fields=['kind','approvalId','ownerId','repository','assignmentId','originalManifest','reviewedCommit','migrationDigest','scope','productionAllowed','customerDataAccess','additionalSpendCents','historicalProvenanceVerified','freshBaselineApproved','protectedApprovalRunId','issuedAt','validUntilRevoked','executionAuthorized','checks'];
  if(!exactKeys(a,fields)||a.kind!=='alpha-v2-mike-owner-policy-v2'||!hex64.test(a.approvalId)||a.ownerId!==ownerId||
   a.repository!==repository||a.assignmentId!=='8019'||a.originalManifest!==originalManifest||a.reviewedCommit!==reviewedCommit||
   a.migrationDigest!==migrationDigest||a.scope!=='mike-private-staging'||a.productionAllowed!==false||a.customerDataAccess!==false||
   a.additionalSpendCents!==0||a.historicalProvenanceVerified!==false||a.freshBaselineApproved!==true||a.validUntilRevoked!==true||a.executionAuthorized!==false||!positiveInt(a.protectedApprovalRunId))reject('Owner policy scope mismatch');
  const checkTime=()=>{const t=now();if(!positiveInt(t)||!positiveInt(a.issuedAt)||a.issuedAt>t)reject('Owner policy issuance invalid');};
  checkTime();
  if(revocations?.version!==1||!Array.isArray(revocations.revokedIds)||revocations.revokedIds.some(x=>typeof x!=='string'||!hex64.test(x))||revocations.revokedIds.includes(a.approvalId))reject('Owner policy revoked or unavailable');
  const approval=await readProtectedApproval(a.protectedApprovalRunId);
  const ordered=requiredChecks.map(([workflowId,event])=>{const c=a.checks?.find?.(x=>x?.workflowId===workflowId&&x.event===event);return {workflowId,event,runId:c?.runId};});
  const expectedComment='APPROVE STANDING MIKE 8019 '+createHash('sha256').update(JSON.stringify({reviewedCommit,migrationDigest,checks:ordered,protectedApprovalRunId:a.protectedApprovalRunId})).digest('hex');
  if(approval?.repository!==signerRepository||approval.runId!==a.protectedApprovalRunId||approval.workflowId!==signerWorkflowId||
   approval.event!=='workflow_dispatch'||approval.ref!=='refs/heads/main'||approval.environment!=='alpha-v2-signing'||
   approval.state!=='approved'||approval.reviewerId!==ownerId||approval.conclusion!=='success'||
   approval.comment!==expectedComment||approval.preflightConclusion!=='success'||approval.signConclusion!=='success')reject('Protected owner approval not independently recorded');
  if(!Array.isArray(a.checks)||a.checks.length!==requiredChecks.length)reject('Incomplete machine verification');
  const used=new Set();
  for(const [workflowId,event] of requiredChecks){
   const matches=a.checks.filter(c=>c?.workflowId===workflowId&&c.event===event);
   if(matches.length!==1||!exactKeys(matches[0],['workflowId','event','runId'])||!positiveInt(matches[0].runId)||used.has(matches[0].runId))reject('Invalid machine verification reference');
   const c=matches[0];used.add(c.runId);
   const run=await readWorkflowRun(c.runId);
   if(run?.repository!==repository||run.runId!==c.runId||run.workflowId!==workflowId||run.event!==event||run.headSha!==reviewedCommit||
    run.status!=='completed'||run.conclusion!=='success'||!positiveInt(run.completedAt)||run.completedAt>a.issuedAt)reject('Machine verification failed or mismatched');
  }
  checkTime();
  if(await readSignerHead()!==head)reject('Signer revision changed during verification');
  return Object.freeze({ownerAuthorized:true,machineVerificationPassed:true,independentHumanReview:false,
   freshBaselineApproved:true,historicalProvenanceVerified:false,executionAuthorized:false,approvalId:a.approvalId,reviewedCommit,migrationDigest,signerHead:head,validUntilRevoked:true});
 };
}
