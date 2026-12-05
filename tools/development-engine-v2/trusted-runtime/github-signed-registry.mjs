import {createSignedReusableApprovalReader} from './signed-reusable-approval.mjs';
const repository='AlphaActivities/aksarbenlocksmiths';
const registryRef='refs/heads/alpha-v2-approval-registry';
// The caller supplies an authenticated read-only transport. Registry branch
// contents are untrusted until the independently pinned signature is verified.
export function createGitHubSignedRegistry({readContents,publicKey}) {
 if(typeof readContents!=='function') throw Error('Registry transport required');
 async function readJson(path,ref) {
  const file=await readContents({repository,path,ref});
  if(file===null) return null;
  if(file?.type!=='file'||file.encoding!=='base64'||typeof file.content!=='string'||file.content.length>6000000) throw Error('Invalid registry file');
  return JSON.parse(Buffer.from(file.content,'base64').toString('utf8'));
 }
 return createSignedReusableApprovalReader({
  repository,publicKey,
  readEntry:batchId=>readJson('approvals/'+batchId+'.json',registryRef),
  readFileAtCommit:async ({commit,path})=>({commit,manifest:await readJson(path,commit)})
 });
}
