import {readFile,appendFile} from 'node:fs/promises';
import {browserPinnedApproval} from './browser-pinned-approval.mjs';
import {requireBatch002ReleaseReady} from './batch002-release-gate.mjs';
import {validateFreshVerificationRequest} from './trusted-runtime/verification-fresh-request.mjs';
const suites={
 'notification-healthy':'healthy',
 'notification-pending-worker':'pending-worker',
 'notification-denied':'denied',
 'notification-unsupported':'unsupported',
 'notification-push-disabled':'push-disabled'
};
export async function resolveBrowserVerification(request,trustedCheckout,readApproval=browserPinnedApproval){
 if(!request||typeof request.batchId!=='string'||!/^[0-9]{3,12}$/.test(request.batchId))throw Error('Invalid browser verification batch');
 // This resolver independently locates the immutable signed approval.
 const {manifest,commit}=await readApproval(request.batchId,trustedCheckout);
 validateFreshVerificationRequest(request,manifest);
 // Preserve Batch 002's existing ten-position release gate. Do not bypass.
 if(request.batchId==='002')requireBatch002ReleaseReady(manifest,manifest);
 if(!suites[request.suite])throw Error('Unapproved notification suite');
 return {base:request.base,suite:suites[request.suite],position:request.position,batchId:request.batchId,commit};
}
if(process.argv[1]&&import.meta.url===new URL('file:'+process.argv[1]).href){
 const [requestFile,trustedCheckout]=process.argv.slice(2);
 if(!requestFile||!trustedCheckout||!process.env.GITHUB_OUTPUT)throw Error('Missing browser verification input');
 const request=JSON.parse(await readFile(requestFile,'utf8'));
 const result=await resolveBrowserVerification(request,trustedCheckout);
 await appendFile(process.env.GITHUB_OUTPUT, ['base='+result.base,'scenario='+result.suite,'position='+result.position,'batch='+result.batchId,''].join('\n'));
 console.log('Independently registered verification request validated');
}
