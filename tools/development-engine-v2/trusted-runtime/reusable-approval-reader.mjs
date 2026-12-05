import {createPinnedApprovalReader} from './pinned-approval-reader.mjs';

// The registry port must be independently authorized and append-only.
// Neither a submitted manifest nor a candidate may supply the revision.
export function createReusableApprovalReader({readRegisteredCommit,readFileAtCommit}) {
  if(typeof readRegisteredCommit!=='function'||typeof readFileAtCommit!=='function')
    throw Error('Trusted registry ports required');
  return async batchId=>{
    if(typeof batchId!=='string'||!/^[0-9]{3,12}$/.test(batchId))
      throw Error('Invalid batch ID');
    const commit=await readRegisteredCommit(batchId);
    if(typeof commit!=='string'||!/^[a-f0-9]{40}$/.test(commit))
      throw Error('Batch approval is not registered');
    const read=createPinnedApprovalReader({[batchId]:commit},readFileAtCommit);
    return read(batchId);
  };
}
