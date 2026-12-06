import {createGitHubIndependentRegistration} from './trusted-runtime/github-independent-registration.mjs';
import {createIndependentApprovalAgreement} from './trusted-runtime/independent-approval-agreement.mjs';
import {createGitHubSignedRegistry} from './trusted-runtime/github-signed-registry.mjs';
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
  if(Object.hasOwn(approvedSnapshot,batchId)) return read(batchId);
  const publicKey=process.env.ALPHA_APPROVAL_PUBLIC_KEY;
  if(!publicKey) throw Error('Independent approval key not configured');
  const readContents=async ({repository,path,ref})=>{
    if(repository==='AlphaActivities/alpha-v2-independent-signer'){
      if(ref!=='refs/heads/main'||!/^approvals\/[0-9]{3,12}\.json$/.test(path)) throw Error('Invalid independent registration location');
      const response=await fetch('https://raw.githubusercontent.com/'+repository+'/main/'+path,{redirect:'error',signal:AbortSignal.timeout(15000)});
      if(response.status===404) return null;
      if(!response.ok) throw Error('Independent registration read failed: '+response.status);
      return {type:'file',encoding:'base64',content:Buffer.from(await response.arrayBuffer()).toString('base64')};
    }
    const url='https://api.github.com/repos/'+repository+'/contents/'+path+'?ref='+encodeURIComponent(ref);
    const headers={Accept:'application/vnd.github+json'};
    if(repository==='AlphaActivities/aksarbenlocksmiths'&&process.env.GITHUB_TOKEN) headers.Authorization='Bearer '+process.env.GITHUB_TOKEN;
    const response=await fetch(url,{headers,redirect:'error',signal:AbortSignal.timeout(15000)});
    if(response.status===404) return null;
    if(!response.ok) throw Error('Approval registry read failed: '+response.status);
    return response.json();
  };
  const signed=createGitHubSignedRegistry({publicKey,readContents});
  const readIndependentCommit=createGitHubIndependentRegistration({readContents});
  return createIndependentApprovalAgreement({readSignedApproval:signed,readIndependentCommit})(batchId);
}
