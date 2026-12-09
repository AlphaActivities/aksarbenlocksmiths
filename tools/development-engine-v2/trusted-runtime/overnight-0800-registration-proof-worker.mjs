// Private one-shot Workflow diagnostic. No HTTP access or mutation ports.
import {WorkflowEntrypoint} from 'cloudflare:workers';
import postgres from 'postgres';
import {prepareOvernight0800Candidate} from './overnight-0800-candidate.mjs';
import {verifyPublishedOvernight0800} from './overnight-0800-signer-readback.mjs';
import {makeOvernightRegistrationPostgres} from './overnight-0800-registration-postgres.mjs';

export default {fetch: () => new Response(null,{status:404})};

export class OvernightRegistrationProof extends WorkflowEntrypoint {
 async run(event,step) {
  const candidateProof=event.instanceId==='alpha-v2-0800-candidate-proof-v2';
  if((!candidateProof&&event.instanceId!=='alpha-v2-0800-registration-proof-v1') ||
     event.payload?.batchId!=='0800') throw Error('Unapproved registration diagnostic');
  const proof=await step.do('Read bounded registration through private Hyperdrive', {
   retries:{limit:0,delay:'1 second'},timeout:'30 seconds'
  }, async () => {
   try {
    const ports=makeOvernightRegistrationPostgres({env:this.env,postgresFactory:postgres,enabled:true});
    const registration=await ports.readRegistration({batchId:'0800'});
    if(!registration) throw Error('Empty registration');
    return {verified:true,registration};
   } catch {
    throw Error('Restricted registration could not be verified');
   }
  });
  if(!candidateProof) return proof;
  const grant=await step.do('Verify independent signer and current revocation ledger', {retries:{limit:0,delay:'1 second'},timeout:'30 seconds'}, async()=>{
   return verifyPublishedOvernight0800({registered:proof.registration});
  });
  return step.do('Compute exact candidate from approved immutable source',{retries:{limit:0,delay:'1 second'},timeout:'30 seconds'},async()=>{
   const {sourceCommit,allowedPaths:[path]}=proof.registration;
   const source=await fetch('https://raw.githubusercontent.com/AlphaActivities/aksarbenlocksmiths/'+sourceCommit+'/'+path,
    {redirect:'manual',cache:'no-store'});
   if(source.status!==200) throw Error('Exact approved staging source unavailable');
   const css=await source.text();
   if(css.length>1_000_000) throw Error('Exact approved source is too large');
   const {base,digest}=await prepareOvernight0800Candidate({registration:proof.registration,grant,files:{[path]:css},now:Date.now()});
   return {verified:true,batchId:'0800',assignmentId:'8018',base,digest,publication:'none'};
  });
 }
}
