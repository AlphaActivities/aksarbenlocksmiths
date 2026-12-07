import {validateIntake} from './dynamic-intake.mjs';

const SHA=/^[a-f0-9]{40}$/;
const DIGEST=/^[a-f0-9]{64}$/;
const URL=/^https:\/\/github\.com\/AlphaActivities\/([A-Za-z0-9_.-]+)\/[A-Za-z0-9_.-]+\/(?:actions\/runs\/[1-9][0-9]*|blob\/[a-f0-9]{40}\/.+)$/;
const TASKS=Object.freeze({9:'019',10:'020'});
const KIND='batch002-independent-audit';
const REQUIREMENTS=Object.freeze({
  9:['mike-source','missy-source','juan-source','parity-report'],
  10:['approved-manifest','github-acceptance','signed-approval','supabase-matching-receipt','real-device-attestation']
});

const exactKeys=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&
 Object.keys(value).sort().join(',')===keys.slice().sort().join(',');

// Audit plans grant no source write or development publication rights.
// Approval is separately signed and read through the existing trusted registry.
export function validateBatch002AuditPlan(approved,position){
 const task=approved?.tasks?.[position-1],plan=task?.execution;
 if(approved?.batchId!=='002'||approved.client!=='mike'||
   !Object.hasOwn(TASKS,position)||task?.position!==position||
   task.assignmentId!==TASKS[position])return null;
 if(plan?.mode!=='independent-audit')return null;
 if(!exactKeys(plan,['mode','base','reportDigest','requirements'])||
    !SHA.test(plan.base??'')||!DIGEST.test(plan.reportDigest??'')||
    JSON.stringify(plan.requirements)!==JSON.stringify(REQUIREMENTS[position]))
  throw Error('Invalid independent Batch 002 audit plan');
 return plan;
}

// All audit evidence is immutable, explicitly signed and tied to the precise
// approved position and sources. An unsigned screenshot or generic QA run
// cannot be reclassified into an independent completion receipt.
export function validateBatch002AuditReceipt({approved,position,receipt,readEvidence,readApproval}){
 const plan=validateBatch002AuditPlan(approved,position);
 if(!plan)throw Error('Independent audit plan not approved');
 if(typeof readEvidence!=='function'||typeof readApproval!=='function')
  throw Error('Missing independent audit evidence ports');
 return (async()=>{
  if(!exactKeys(receipt,['kind','batchId','client','position','assignmentId','base','reportDigest','requirements','attestation','signatureRef'])||
    receipt.kind!==KIND||receipt.batchId!=='002'||receipt.client!=='mike'||
    receipt.position!==position||receipt.assignmentId!==TASKS[position]||
    receipt.base!==plan.base||receipt.reportDigest!==plan.reportDigest||
    JSON.stringify(receipt.requirements)!==JSON.stringify(plan.requirements)||
    typeof receipt.attestation!=='string'||!receipt.attestation.trim()||receipt.attestation.length>4096||
    !SHA.test(receipt.signatureRef??''))
    throw Error('Independent audit receipt differs from approved scope');
  const signed=await readApproval(receipt.signatureRef);
  if(signed?.signed!==true||signed.batchId!=='002'||signed.position!==position||
     signed.assignmentId!==TASKS[position]||signed.base!==plan.base||
     signed.reportDigest!==plan.reportDigest||signed.attestation!==receipt.attestation)
    throw Error('Independent audit signature not verified');
  const evidence=await readEvidence(receipt);
  if(evidence?.state!=='verified'||evidence.batchId!=='002'||
     evidence.position!==position||evidence.reportDigest!==plan.reportDigest||
     evidence.approvedBase!==plan.base||
     !Array.isArray(evidence.requirements)||JSON.stringify(evidence.requirements)!==JSON.stringify(plan.requirements))
    throw Error('Independent audit artifacts missing or changed');
  if(position===10){
   const real=evidence.realDevice;
   if(!real||real.actualIphoneObserved!==true||real.appClosedNotificationObserved!==true||
      real.attestedByAuthorizedOwner!==true||!SHA.test(real.deviceEvidenceSha??'')||
      evidence.supabaseMatchingReceipt!==true||evidence.signedApprovalVerified!==true||
      evidence.githubAcceptanceVerified!==true)
    throw Error('Real device and matching durable acceptance are required');
  }
  return {kind:'independent-audit',batchId:'002',position,assignmentId:TASKS[position],
   base:plan.base,reportDigest:plan.reportDigest,signatureRef:receipt.signatureRef,
   requirements:[...plan.requirements],verified:true};
 })();
}

export const batch002AuditRequirements=REQUIREMENTS;
