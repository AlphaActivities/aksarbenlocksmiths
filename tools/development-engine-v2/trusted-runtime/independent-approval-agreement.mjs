// Both approval ports must be independently controlled. Fail closed on disagreement.
export function createIndependentApprovalAgreement({readSignedApproval,readIndependentCommit}) {
  if(typeof readSignedApproval!=='function'||typeof readIndependentCommit!=='function') throw Error('Independent approval ports required');
  return async batchId=>{
    if(typeof batchId!=='string'||!/^[0-9]{3,12}$/.test(batchId)) throw Error('Invalid batch ID');
    const commit=await readIndependentCommit(batchId);
    if(typeof commit!=='string'||!/^[a-f0-9]{40}$/.test(commit)) throw Error('Independent approval missing');
    const approval=await readSignedApproval(batchId);
    if(approval?.commit!==commit||approval?.manifest?.batchId!==batchId) throw Error('Independent approval disagreement');
    return approval;
  };
}
