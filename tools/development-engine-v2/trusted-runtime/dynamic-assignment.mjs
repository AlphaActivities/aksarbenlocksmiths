import {validateIntake} from '../dynamic-intake.mjs';
import {executeDynamicCandidate} from './dynamic-candidate.mjs';
import {durableAcceptancePorts} from './dynamic-durable-ports.mjs';

const once = { retries: { limit: 0, delay: '1 second' }, timeout: '60 seconds' };

// Durable orchestration contract. Ports must be bound to independently trusted services.
export async function runDynamicAssignment({manifest,approved,position,queue,ports,transport,step}){
 validateIntake(manifest,approved);
 if(!Number.isInteger(position)||!approved.tasks[position-1])throw Error('Invalid position');
 const prefix='batch-'+approved.batchId+'-position-'+position;
 const acceptance = durableAcceptancePorts({step,transport,batchId:approved.batchId,position});
 const runStep = (name, operation) => step.do(prefix + '-' + name, once, operation);
 const claim=await runStep('claim',()=>queue.claimExpected(position));
 if(!claim)throw Error('Assignment unavailable');
 const source=await runStep('source',()=>ports.readDevelopment(position));
 // The acceptance adapter owns its submission and polling steps.
 const result=await executeDynamicCandidate({
  manifest,approved,position,base:source.sha,files:source.files,
  ports:{
   propose: input=>runStep('proposal',()=>ports.propose(input)),
   testCandidate: acceptance.testCandidate
  }
 });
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
