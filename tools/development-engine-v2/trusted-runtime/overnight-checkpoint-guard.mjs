// Pure isolation layer for protected, separately verified durable receipts.
const HEX=/^[a-f0-9]{64}$/;
const BATCH=/^\d{3,6}$/;
export function assertRegisteredOvernightCheckpoint(checkpoint,registration){
 if(!checkpoint||!registration||typeof checkpoint.batchId!=='string'||
  !BATCH.test(checkpoint.batchId)||checkpoint.batchId==='002'||
  checkpoint.version!==1||
  checkpoint.manifestDigest!==registration.manifestDigest||
  !HEX.test(checkpoint.manifestDigest??'')||
  registration.batchId!==checkpoint.batchId||
  checkpoint.approvalCommit!==registration.approvalCommit||
  checkpoint.revision<0||!Number.isSafeInteger(checkpoint.revision)||
  registration.registrationVerified!==true||
  !Number.isInteger(registration.taskCount)||
  registration.taskCount!==checkpoint.tasks?.length||
  !/^[a-f0-9]{40}$/.test(registration.approvalCommit??'')||
  checkpoint.productionAllowed!==false||
  checkpoint.liveCustomerWritesAllowed!==false||
  checkpoint.maxSpendCents!==0)
  throw Error('Overnight checkpoint is not bound to a protected registration');
 return true;
}
export function makeRegisteredCheckpointPorts({readCheckpoint,readRegistered}){
 if(typeof readCheckpoint!=='function'||typeof readRegistered!=='function')
  throw Error('Protected checkpoint and registration readers are missing');
 return {
  loadCheckpoint:async(batchId)=>{
   if(typeof batchId!=='string'||!BATCH.test(batchId)||batchId==='002')
    throw Error('Overnight checkpoint identity invalid');
   const [checkpoint,registration]=await Promise.all([
    readCheckpoint(batchId),readRegistered({batchId})
   ]);
   assertRegisteredOvernightCheckpoint(checkpoint,registration);
   return checkpoint;
  }
 };
}
