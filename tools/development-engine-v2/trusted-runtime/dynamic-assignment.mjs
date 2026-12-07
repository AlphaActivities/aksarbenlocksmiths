import {validateIntake} from '../dynamic-intake.mjs';
import {executeDynamicCandidate} from './dynamic-candidate.mjs';
import {durableAcceptancePorts} from './dynamic-durable-ports.mjs';

import {runVerificationAssignment} from './verification-assignment.mjs';
import {runBatch002AuditAssignment} from './batch002-audit-assignment.mjs';

const once = { retries: { limit: 0, delay: '1 second' }, timeout: '60 seconds' };

// Durable orchestration contract. Ports must be bound to independently trusted services.
export async function runDynamicAssignment({manifest,approved,position,queue,ports,transport,step,standingManifest=null}){
 validateIntake(manifest,approved);
 if(!Number.isInteger(position)||!approved.tasks[position-1])throw Error('Invalid position');
 if(approved.tasks[position-1].execution?.mode==='verify-only')return runVerificationAssignment({manifest,approved,position,queue,ports,step});
 if(approved.batchId==='002'&&approved.tasks[position-1].execution?.mode==='independent-audit')
  return runBatch002AuditAssignment({manifest,approved,position,queue,ports,step});
 const prefix='batch-'+approved.batchId+'-position-'+position;
 const acceptance = durableAcceptancePorts({step,transport,batchId:approved.batchId,position,standingManifest});
 const runStep = (name, operation) => step.do(prefix + '-' + name, once, operation);
 const claim=await runStep('claim',()=>queue.claimExpected(position));
 if(!claim){
  if(typeof queue.readVerified!=='function')throw Error('Assignment unavailable');
  const saved=await runStep('read-verified',()=>queue.readVerified(position));
  // A previously blocked task must never be mistaken for a verified one.
  const sha=/^[a-f0-9]{40}$/, digest=/^[a-f0-9]{64}$/;
  if(!saved||!sha.test(saved.requestSha??'')||!sha.test(saved.base??'')||saved.sha!==saved.requestSha||!digest.test(saved.digest??'')||!Number.isSafeInteger(saved.runId)||saved.runId<1)throw Error('Assignment unavailable or invalid receipt');
  const proof=await runStep('recheck-verified',()=>transport.poll({position,base:saved.base,digest:saved.digest,sha:saved.requestSha}));
  if(proof?.state!=='passed'||proof.receipt?.runId!==saved.runId||proof.receipt?.sha!==saved.requestSha||proof.receipt?.base!==saved.base||proof.receipt?.digest!==saved.digest||proof.receipt?.position!==position)throw Error('Recovered acceptance mismatch');
  if(ports.publishStaging||ports.awaitStaging){
   if(typeof ports.readStagingReceipt!=='function'||saved.staging?.state!=='verified'||!sha.test(saved.staging.sha??''))throw Error('Missing recovered staging proof');
   const staging=await runStep('recheck-staging',()=>ports.readStagingReceipt(saved.staging.sha));
   if(staging?.state!=='verified'||staging.sha!==saved.staging.sha)throw Error('Recovered staging mismatch');
  }else if(saved.staging)throw Error('Unexpected recovered staging');
  return {status:'verified',position,sha:saved.staging?.sha??saved.sha};
 }
 let source;
 let result;
 try {
  source=await runStep('source',()=>ports.readDevelopment(position));
  // No publication until acceptance. A failed candidate is a blocked task,
  // not a successful retry and not an orphaned 'running' database lease.
  result=await executeDynamicCandidate({
   manifest,approved,position,base:source.sha,files:source.files,
   ports:{
    propose: input=>runStep('proposal',()=>ports.propose(input)),
    testCandidate: acceptance.testCandidate
   }
  });
 } catch(error) {
  if(typeof queue.fail!=='function')throw error;
  const failureKind=error?.message==='Acceptance failed'||error?.message==='Acceptance mismatch'?'acceptance_failed':'execution_failed';
  const detail=JSON.stringify({
   kind:failureKind, batchId:approved.batchId,position,
   sourceBase:source?.sha??null,
   note:'Private candidate was rejected, no staging or production publication',
   message:String(error?.message??'Unknown failure').slice(0,200)
  });
  await runStep('blocked',()=>queue.fail(claim,{status:'blocked',evidence:detail}));
  return {status:'blocked',position,kind:failureKind};
 }
 // No publication until the independently accepted candidate is pinned.
 const published=await runStep('publish',()=>ports.publishAccepted({position,base:source.sha,candidate:result.candidate,receipt:result.receipt}));
 if(published?.verified!==true||published.digest!==result.receipt.digest||!(/^[a-f0-9]{40}$/).test(published.sha??''))throw Error('Publication not verified');
 let staging;
 if(ports.publishStaging||ports.awaitStaging){
  if(typeof ports.publishStaging!=='function'||typeof ports.awaitStaging!=='function')throw Error('Incomplete staging ports');
  const promoted=await runStep('staging-publish',()=>ports.publishStaging({position,base:source.sha,candidate:result.candidate,receipt:result.receipt}));
  if(promoted.digest!==result.receipt.digest||!(/^[a-f0-9]{40}$/).test(promoted.sha??''))throw Error('Invalid staging promotion');
  staging=await ports.awaitStaging(promoted.sha);
  if(staging.state!=='verified'||staging.sha!==promoted.sha)throw Error('Staging not verified');
 }
 await runStep('finish',()=>queue.finish(claim,{status:'verified',evidence:JSON.stringify({
  runId:result.receipt.runId, requestSha:result.receipt.sha, base:source.sha, sha:published.sha, digest:published.digest, ...(staging?{staging}:{})
 })}));
 return {status:'verified',position,sha:staging?.sha??published.sha};
}
