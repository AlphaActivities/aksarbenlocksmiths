import {validateDynamicEnvelope,verifyDynamicAcceptance} from './dynamic-ci-adapter.mjs';
// Trusted transport must pin the request commit and fetch authenticated GitHub evidence.
export function dynamicAcceptanceTransport({approved,transport,branch,workflowPath}){
 if(!branch||!workflowPath)throw Error('Missing trusted workflow identity');
 return {
 async submit(envelope){
  await validateDynamicEnvelope(envelope,approved);
  const result=await transport.publishRequest(envelope);
  if(!/^[a-f0-9]{40}$/.test(result?.sha??''))throw Error('Invalid request commit');
  const stored=await transport.readRequest(result.sha);
  await validateDynamicEnvelope(stored,approved);
  if(stored.batchId!==envelope.batchId||stored.client!==envelope.client||stored.digest!==envelope.digest||stored.base!==envelope.base||stored.position!==envelope.position)throw Error('Request publication mismatch');
  return {sha:result.sha,digest:envelope.digest,base:envelope.base,position:envelope.position};
 },
 async poll(request){
  const envelope=await transport.readRequest(request.sha);
  await validateDynamicEnvelope(envelope,approved);
  if(envelope.digest!==request.digest||envelope.base!==request.base||envelope.position!==request.position)throw Error('Pinned request mismatch');
  const evidence=await transport.readEvidence(request.sha);
  if(evidence?.state==='pending')return {state:'pending'};
  if(evidence?.state!=='complete')throw Error('Acceptance failed');
  return {state:'passed',receipt:await verifyDynamicAcceptance({envelope,approved,requestSha:request.sha,status:evidence.status,run:evidence.run,branch,workflowPath})};
 }
 };
}
