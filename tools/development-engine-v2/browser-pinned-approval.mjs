import {execFileSync} from 'node:child_process';
import {createPinnedApprovalReader} from './trusted-runtime/pinned-approval-reader.mjs';
import {pinnedApprovalCommits} from './trusted-runtime/pinned-approval-commits.mjs';

// Run from independently pinned functional checkout, not the candidate checkout.
export async function browserPinnedApproval(batchId, trustedCheckout) {
  const approvedSnapshot = Object.freeze({...pinnedApprovalCommits});
  const read = createPinnedApprovalReader(approvedSnapshot, async ({commit,path}) => {
    const value = execFileSync('git',['show',commit+':'+path],{
      cwd:trustedCheckout,encoding:'utf8',maxBuffer:4*1024*1024
    });
    return {commit,manifest:JSON.parse(value)};
  });
  return read(batchId);
}
