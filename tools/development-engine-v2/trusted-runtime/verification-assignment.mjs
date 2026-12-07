import {validateIntake} from '../dynamic-intake.mjs';
import {verifyPinnedSource} from './verification-only.mjs';
export async function runVerificationAssignment({manifest,approved,position,queue,ports,step}){
 validateIntake(manifest,approved);
 const task=approved.tasks[position-1];
 if(task?.execution?.mode!=='verify-only'||!ports.verification)throw Error('Verification route unavailable');
 const v=ports.verification;
 if(['readSource','accept','recheck'].some(k=>typeof v[k]!=='function'))throw Error('Missing verification transport');
 const run=(name,fn)=>step.do('batch-'+approved.batchId+'-position-'+position+'-verify-'+name,{retries:{limit:0,delay:'1 second'},timeout:'60 seconds'},fn);
 const claim=await run('claim',()=>queue.claimExpected(position));
 const saved=claim?null:await run('recover',()=>queue.readVerified(position));
 if(!claim&&(!saved||saved.kind!=='verification-only'||saved.base!==task.execution.base))throw Error('Invalid recovered verification');
 let result;
 try{
 result=await verifyPinnedSource({approved,position,readSource:base=>run('source',()=>v.readSource(base)),accept:req=>claim?v.accept(req):saved.receipt,recheck:(id,req,receipt)=>v.recheck(id,req,receipt)});
 }catch(error){
 // The trusted GitHub submission may have committed an immutable request even
 // when an API response was interrupted. Never turn this uncertainty into a
 // terminal blocked receipt; a replay must recover its durable submission.
 if(!claim)throw error;
 if(error?.message==='Fresh verification deadline exceeded'||
    error?.message==='Quarantine request publication uncertain'||
    error?.message==='Unconfirmed quarantine request publication')throw error;
 await run('blocked',()=>queue.finish(claim,{status:'blocked',evidence:JSON.stringify({kind:'verification-failed',message:String(error.message).slice(0,200)})}));
 return {status:'blocked',position};
 }
 if(claim)await run('finish',()=>queue.finish(claim,{status:'verified',evidence:JSON.stringify({kind:'verification-only',base:result.sha,receipt:result.receipt})}));
 return {status:'verified',position,sha:result.sha};
}
