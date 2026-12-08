import {planObjectiveAutomatically} from '../objective-planning-ai.mjs';
import {registerSignedObjective} from '../objective-registration.mjs';
import {activationInstanceId} from '../batch-identity.mjs';

// Internal authenticated Cloudflare Workflow orchestration.
// Caller cannot provide authority, source files, signer or registration receipts.
// These ports must be bound by private runtime wiring, never request JSON.
export async function activateAutonomousObjective({objective,ai,freePlanConfirmed,publicKey,
 ports,now=new Date()}){
 const required=['requireOwner','readSourceSnapshot','readSignedGrant','readRevocations',
  'readSignerCommit','registerManifest','readRegistered','dispatchWorkflow'];
 if(!ports||required.some(p=>typeof ports[p]!=='function')||!publicKey)
  throw Error('Private autonomous activation ports not configured');
 const owner=await ports.requireOwner();
 if(owner!==true)throw Error('Verified owner authorization required');
 const source=await ports.readSourceSnapshot({
  repository:'AlphaActivities/aksarbenlocksmiths',
  paths:['src/admin/main.tsx','src/admin/admin.css']
 });
 if(!source||!/^[a-f0-9]{40}$/.test(source.sha??'')||
  !source.files||Object.keys(source.files).length!==2)
  throw Error('Immutable inspected source snapshot unavailable');
 const plan=await planObjectiveAutomatically({ai,freePlanConfirmed,objective,
  sourceSha:source.sha,sourceFiles:source.files,firstAssignmentId:11});
 // The independent revocation ledger must be read fresh on every submission.
 const [signedGrant,ledger,signerCommit]=await Promise.all([
  ports.readSignedGrant(),ports.readRevocations(),ports.readSignerCommit()
 ]);
 // A previously prepared review candidate does not count as an autonomous
 // completion. Only a new signed manifest and durable registration may launch.
 const registered=await registerSignedObjective({manifest:plan.manifest,
  signedGrant,publicKey,ledger,signerCommit,now,
  register:ports.registerManifest,readBack:ports.readRegistered});
 const instanceId=activationInstanceId(plan.manifest.batchId);
 const result=await ports.dispatchWorkflow({instanceId,
  manifest:plan.manifest,manifestDigest:registered.manifestDigest});
 if(result?.instanceId!==instanceId||result?.manifestDigest!==registered.manifestDigest||
  !['created','already-exists'].includes(result.status))
  throw Error('Private Workflow submission not confirmed');
 return {status:'submitted',batchId:'002',assignments:registered.taskCount,
  instanceId,manifestDigest:registered.manifestDigest,productionAllowed:false};
}
