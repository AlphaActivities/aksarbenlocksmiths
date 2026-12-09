import {MAX_OVERNIGHT_ASSIGNMENTS} from './batch-identity.mjs';
// Read only owner pilot preflight. This file never signs, registers, claims,
// launches a Cloudflare Workflow, runs AI or deploys code.
// All evidence comes from separately authenticated trusted read ports.
const BATCH=/^0[89]\d{2}$/;
const SHA=/^[0-9a-f]{64}$/;
const COMMIT=/^[0-9a-f]{40}$/;
const blocked=(batchId,reason)=>Object.freeze({
 batchId,state:'blocked',reason,readyForProtectedReview:false,
 canLaunch:false,productionAllowed:false,additionalSpendCents:0
});
export async function readOvernightPilotReadiness({batchId,ports}={}){
 if(typeof batchId!=='string'||!BATCH.test(batchId)||
  !ports||['requireOwner','readClock','readRegistration','verifyGrant',
   'readCheckpoint','inspectRunner'].some(p=>typeof ports[p]!=='function'))
  throw Error('Private overnight pilot readiness ports unavailable');
 // Authentication before any database, signer or infrastructure inspection.
 if(await ports.requireOwner()!==true)throw Error('Owner authorization required');
 const now=await ports.readClock();
 if(!Number.isFinite(now))throw Error('Trusted readiness clock unavailable');
 // Refuse a future instance before the owner has entered the authorized window.
 // This is a read-only eligibility check, never permission to launch.
 const registration=await ports.readRegistration({batchId});
 if(registration===null)return blocked(batchId,'registration-missing');
 if(registration?.batchId!==batchId||
  !SHA.test(registration.manifestDigest??'')||
  !COMMIT.test(registration.approvalCommit??'')||
  registration.registrationVerified!==true||
  !Number.isInteger(registration.taskCount)||registration.taskCount<1||
  registration.taskCount>MAX_OVERNIGHT_ASSIGNMENTS||
  registration.productionAllowed!==false||registration.additionalSpend!==0||
  !Number.isSafeInteger(registration.firstAssignmentId)||
  registration.firstAssignmentId<8000||
  registration.firstAssignmentId+registration.taskCount-1>Number.MAX_SAFE_INTEGER)
  return blocked(batchId,'registration-invalid');
 const grant=await ports.verifyGrant({
  batchId,manifestDigest:registration.manifestDigest,
  approvalCommit:registration.approvalCommit
 });
 if(grant?.verified!==true||grant.batchId!==batchId||
  grant.manifestDigest!==registration.manifestDigest||
  grant.revoked!==false||grant.productionAllowed!==false||
  grant.additionalSpend!==0||
  !Number.isFinite(grant.expiresAt)||grant.expiresAt<=now||
  !Number.isFinite(grant.windowStart)||!Number.isFinite(grant.windowEnd)||
  now<grant.windowStart||now>=grant.windowEnd||
  grant.windowEnd<=grant.windowStart||grant.windowEnd-grant.windowStart>16*3600000||
  grant.expiresAt<grant.windowEnd||
  !Number.isInteger(grant.taskCount)||grant.taskCount<registration.taskCount||
  !Number.isSafeInteger(grant.firstAssignmentId)||grant.firstAssignmentId<8000||
  registration.firstAssignmentId<grant.firstAssignmentId||
  registration.firstAssignmentId+registration.taskCount-1>
   grant.firstAssignmentId+grant.taskCount-1)
  return blocked(batchId,'independent-grant-unavailable');
 const checkpoint=await ports.readCheckpoint({batchId});
 if(checkpoint===null)return blocked(batchId,'checkpoint-unavailable');
 if(checkpoint?.batchId!==batchId||
  checkpoint.manifestDigest!==registration.manifestDigest||
  checkpoint.approvalCommit!==registration.approvalCommit||
  checkpoint.enabled!==true||
  !Number.isFinite(checkpoint.windowStart)||!Number.isFinite(checkpoint.windowEnd)||
  checkpoint.windowStart!==grant.windowStart||
  checkpoint.windowEnd!==grant.windowEnd||
  !Number.isSafeInteger(checkpoint.revision)||checkpoint.revision<0||
  checkpoint.taskCount!==registration.taskCount||
  checkpoint.productionAllowed!==false||checkpoint.additionalSpend!==0)
  return blocked(batchId,'checkpoint-disabled-or-mismatched');
 const runner=await ports.inspectRunner({batchId});
 if(runner?.privateDeploymentVerified!==true||
  runner?.protectedRoleVerified!==true||
  runner?.ownerControlsVerified!==true||
  runner?.productionAllowed!==false||runner?.additionalSpend!==0)
  return blocked(batchId,'private-runtime-not-ready');
 // Even a fully green readback is NOT launch authority.
 return Object.freeze({batchId,state:'protected-review-eligible',
  reason:null,readyForProtectedReview:true,canLaunch:false,
  totalTasks:registration.taskCount,productionAllowed:false,
  additionalSpendCents:0});
}
