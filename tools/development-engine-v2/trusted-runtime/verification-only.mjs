// Verification-only execution contract. No proposal or publication ports.
export async function verifyPinnedSource({approved,position,readSource,accept,recheck}) {
 const task=approved?.tasks?.[position-1], plan=task?.execution;
 if(task?.position!==position||plan?.mode!=='verify-only'||Object.keys(plan).sort().join(',')!=='base,mode,suite'||!/^[a-f0-9]{40}$/.test(plan.base)||!['notification-healthy','notification-pending-worker','notification-denied','notification-unsupported','notification-push-disabled'].includes(plan.suite))throw Error('Invalid verification approval');
 const source=await readSource(plan.base);
 if(source?.sha!==plan.base)throw Error('Source mismatch');
 const request={batchId:approved.batchId,position,base:plan.base,suite:plan.suite};
 const receipt=await accept(request);
 if(!receipt||receipt.state!=='passed'||!Number.isSafeInteger(receipt.runId)||receipt.runId<1||Object.keys(request).some(k=>receipt[k]!==request[k]))throw Error('Acceptance mismatch');
 const proof=await recheck(receipt.runId,request);
 if(!proof||proof.state!=='passed'||proof.runId!==receipt.runId||Object.keys(request).some(k=>proof[k]!==request[k]))throw Error('Independent evidence mismatch');
 return {status:'verified',position,sha:plan.base,receipt:proof};
}
