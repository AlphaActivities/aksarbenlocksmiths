import {validateIntake} from '../dynamic-intake.mjs';
import {executeDynamicCandidate} from './dynamic-candidate.mjs';
// Durable orchestration contract. Ports must be bound to independently trusted services.
export async function runDynamicAssignment({manifest,approved,position,queue,ports,step}){
 validateIntake(manifest,approved);
 if(!Number.isInteger(position)||!approved.tasks[position-1])throw Error('Invalid position');
 const prefix='batch-'+approved.batchId+'-position-'+position;
 const claim=await step.do(prefix+'-claim',()=>queue.claimExpected(position));
 if(!claim)throw Error('Assignment unavailable');
 const source=await step.do(prefix+'-source',()=>ports.readDevelopment(position));
 const result=await step.do(prefix+'-candidate',()=>executeDynamicCandidate({manifest,approved,position,base:source.sha,files:source.files,ports}));
 // No publication until the independently accepted candidate is pinned.
 const published=await step.do(prefix+'-publish',()=>ports.publishAccepted({position,base:source.sha,candidate:result.candidate,receipt:result.receipt}));
 if(published?.verified!==true||published.digest!==result.receipt.digest||!(/^[a-f0-9]{40}$/).test(published.sha??''))throw Error('Publication not verified');
 await step.do(prefix+'-finish',()=>queue.finish(claim,{status:'verified',evidence:JSON.stringify({runId:result.receipt.runId,sha:published.sha,digest:published.digest})}));
 return {status:'verified',position,sha:published.sha};
}
