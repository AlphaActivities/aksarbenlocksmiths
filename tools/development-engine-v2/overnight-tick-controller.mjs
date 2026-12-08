import {evaluateOvernightTick} from './overnight-execution-window.mjs';

// Transport neutral orchestration interface for a future private Worker.
// Each port must be injected by a trusted, separately deployed runtime.
// This code never signs approvals, inserts database rows, sends AI prompts,
// invokes Cloudflare schedules or writes a GitHub branch on its own.
const BATCH=/^\d{3,6}$/;
const required=['loadCheckpoint','verifyIndependentGrant','claimExpected','reconcileLease','readClock'];
export async function runOvernightTick({batchId,ports}={}){
 if(typeof batchId!=='string'||!BATCH.test(batchId)||batchId==='002')
  throw Error('Trusted overnight batch identity required');
 if(!ports||required.some(k=>typeof ports[k]!=='function'))
  throw Error('Trusted durable overnight ports are missing');
 const checkpoint=await ports.loadCheckpoint(batchId);
 if(!checkpoint||typeof checkpoint!=='object'||checkpoint.batchId!==batchId||
  !Number.isSafeInteger(checkpoint.revision)||checkpoint.revision<0)
  throw Error('Versioned durable checkpoint unavailable');
 const authorization=await ports.verifyIndependentGrant({
  batchId:checkpoint.batchId,manifestDigest:checkpoint.manifestDigest
 });
 const now=await ports.readClock();
 const decision=evaluateOvernightTick({checkpoint,authorization,now});
 if(decision.action==='claim'||decision.action==='retry'){
  // The trusted database must implement an atomic compare and claim.
  // No locally generated lease or client supplied completion is trusted.
  const receipt=await ports.claimExpected({
   batchId:checkpoint.batchId,manifestDigest:checkpoint.manifestDigest,
   expectedRevision:checkpoint.revision,
   position:decision.position,assignmentId:decision.assignmentId,
   mode:decision.action,maxSpendCents:0,productionAllowed:false
  });
  if(receipt?.state==='already-claimed'){
   // Never trust the collision response alone. A real durable lease must be
   // checked before another tick or any retry can be considered.
   const current=await ports.reconcileLease({
    batchId:checkpoint.batchId,position:decision.position
   });
   if(current?.batchId!==checkpoint.batchId||
    current?.position!==decision.position||
    !['running','verified','blocked','lost'].includes(current?.status))
    throw Error('Conflicting durable assignment state unavailable');
   return {state:'reconciled',batchId:checkpoint.batchId,
    position:decision.position,status:current.status,
    reason:'atomic-claim-collision'};
  }
  if(receipt?.state!=='claimed'||receipt?.batchId!==checkpoint.batchId||
   receipt?.position!==decision.position||
   receipt?.manifestDigest!==checkpoint.manifestDigest||
   typeof receipt.lease!=='string'||!receipt.lease.trim()||
   receipt.lease.length>128)
   throw Error('Atomic overnight claim receipt does not match');
  return {state:'claimed',batchId:checkpoint.batchId,
   position:decision.position,assignmentId:decision.assignmentId,
   lease:receipt.lease};
 }
 if(decision.action==='reconcile'){
  const receipt=await ports.reconcileLease({
   batchId:checkpoint.batchId,position:decision.position
  });
  if(receipt?.batchId!==checkpoint.batchId||
   receipt?.position!==decision.position||
   !['running','verified','blocked','lost'].includes(receipt?.status))
   throw Error('Independent running lease reconciliation invalid');
  // Reconciliation never issues a new claim. An expired lease must be
  // reconciled by the durable DB contract before another tick can retry.
  return {state:'reconciled',batchId:checkpoint.batchId,
   position:decision.position,status:receipt.status};
 }
 return {state:decision.action,batchId:checkpoint.batchId,
  reason:decision.reason??null,position:decision.position??null,
  completed:decision.completed??null};
}
