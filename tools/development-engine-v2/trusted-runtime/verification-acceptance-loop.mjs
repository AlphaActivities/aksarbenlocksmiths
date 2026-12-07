import {validateFreshVerificationRequest} from './verification-fresh-request.mjs';
const once={retries:{limit:0,delay:'1 second'},timeout:'60 seconds'};
const SHA=/^[a-f0-9]{40}$/;
function assertReceipt(receipt,submission,approved,position){
 const expected=submission.request;
 validateFreshVerificationRequest(expected,approved);
 if(expected.position!==position||!SHA.test(submission.sha??'')||
  !receipt||receipt.state!=='passed'||receipt.sha!==submission.sha||
  !Number.isSafeInteger(receipt.runId)||receipt.runId<1||
  Object.keys(expected).some(key=>receipt[key]!==expected[key]))
  throw Error('Fresh verification receipt differs from pinned request');
 return receipt;
}
// Cloudflare Workflow durable steps prevent duplicate independent request publication
// after replay or Worker restart. Polling is bounded and fails closed.
export async function awaitFreshVerification({approved,position,step,submit,poll}){
 if(typeof submit!=='function'||typeof poll!=='function'||typeof step?.do!=='function'||typeof step?.sleep!=='function')
  throw Error('Durable verification ports unavailable');
 const prefix='batch-'+approved.batchId+'-position-'+position+'-fresh';
 const submission=await step.do(prefix+'-submit',once,submit);
 validateFreshVerificationRequest(submission?.request,approved);
 if(submission.request.position!==position||!SHA.test(submission.sha??''))
  throw Error('Untrusted verification submission');
 for(let i=0;i<20;i++){
  const result=await step.do(prefix+'-poll-'+i,once,()=>poll(submission));
  if(result?.state==='passed')return assertReceipt(result.receipt,submission,approved,position);
  if(result?.state!=='pending')throw Error('Independent verification failed');
  if(i<19)await step.sleep(prefix+'-wait-'+i,'30 seconds');
 }
 throw Error('Fresh verification deadline exceeded');
}
export async function recheckFreshVerification({approved,position,step,poll,receipt}){
 const request={
  kind:'alpha-v2-verify-only',
  batchId:receipt?.batchId,client:receipt?.client,position:receipt?.position,
  base:receipt?.base,suite:receipt?.suite,nonce:receipt?.nonce
 };
 validateFreshVerificationRequest(request,approved);
 if(request.position!==position||!SHA.test(receipt?.sha??'')||!Number.isSafeInteger(receipt?.runId)||receipt.runId<1)
  throw Error('Invalid recovered verification receipt');
 const submission={sha:receipt.sha,request};
 const result=await step.do('batch-'+approved.batchId+'-position-'+position+'-fresh-recheck',
  once,()=>poll(submission));
 if(result?.state!=='passed'||result.receipt?.runId!==receipt.runId)
  throw Error('Recovered GitHub verification changed');
 return assertReceipt(result.receipt,submission,approved,position);
}
