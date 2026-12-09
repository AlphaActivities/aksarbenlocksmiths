import {MAX_OVERNIGHT_ASSIGNMENTS} from './batch-identity.mjs';
// Owner-safe coordinator for a future private Workflow dispatcher.
// The plan itself never authorizes execution. Independent durable signer
// registration and Cloudflare instance readback are required.
import {activationInstanceId} from './batch-identity.mjs';
const SHA=/^[a-f0-9]{64}$/;
export async function dispatchVerifiedOvernight({
 batchId,manifestDigest,authorization,ports
}={}){
 if(typeof batchId!=='string'||!/^\d{3,6}$/.test(batchId)||
  batchId==='002'||!SHA.test(manifestDigest??'')||
  !ports||['readRegistered','verifyIndependentSigner','findInstance','createInstance','readClock']
   .some(k=>typeof ports[k]!=='function'))
  throw Error('Trusted reusable overnight dispatch inputs missing');
 const registered=await ports.readRegistered({batchId});
 if(registered?.batchId!==batchId||registered.manifestDigest!==manifestDigest||
  !registered.registrationVerified||!Number.isInteger(registered.taskCount)||
  registered.taskCount<1||registered.taskCount>MAX_OVERNIGHT_ASSIGNMENTS)
  throw Error('Independently registered overnight manifest missing');
 const now=await ports.readClock();
 if(!Number.isFinite(now))throw Error('Trusted overnight dispatch clock unavailable');
 const grant=await ports.verifyIndependentSigner({
  batchId,manifestDigest,approvalCommit:registered.approvalCommit,
  authorization
 });
 if(grant?.verified!==true||grant.batchId!==batchId||
  grant.manifestDigest!==manifestDigest||grant.revoked!==false||
  grant.productionAllowed!==false||grant.additionalSpend!==0||
  !Number.isInteger(grant.taskCount)||grant.taskCount<registered.taskCount||
  !Number.isFinite(grant.expiresAt)||
  !Number.isFinite(grant.windowStart)||!Number.isFinite(grant.windowEnd)||
  grant.windowEnd<=grant.windowStart||grant.windowEnd-grant.windowStart>16*3600000||
  grant.windowEnd>grant.expiresAt||
  grant.windowStart>now||grant.windowEnd<=now||
  grant.expiresAt<=now)
  throw Error('Independent overnight signer scope missing');
 const instanceId=activationInstanceId(batchId);
 const existing=await ports.findInstance({instanceId});
 if(existing){
  if(existing.instanceId!==instanceId||existing.manifestDigest!==manifestDigest)
   throw Error('Existing Cloudflare instance digest collision');
  return {status:'already-present',batchId,instanceId};
 }
 const created=await ports.createInstance({instanceId,batchId,
  manifestDigest,taskCount:registered.taskCount,
  approvalCommit:registered.approvalCommit,additionalSpend:0,
  productionAllowed:false});
 if(created?.instanceId!==instanceId||
  created.manifestDigest!==manifestDigest||
  !['queued','running'].includes(created.status))
  throw Error('Protected Cloudflare workflow creation receipt mismatch');
 return {status:'queued',batchId,instanceId};
}
