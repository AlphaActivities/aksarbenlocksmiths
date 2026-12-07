import {validateIntake} from '../dynamic-intake.mjs';
import {validateBatch002AuditPlan,validateBatch002AuditReceipt} from '../batch002-audit-evidence.mjs';

const once={retries:{limit:0,delay:'1 second'},timeout:'60 seconds'};

export async function runBatch002AuditAssignment({manifest,approved,position,queue,ports,step}){
 validateIntake(manifest,approved);
 const plan=validateBatch002AuditPlan(approved,position);
 if(!plan||!ports?.audit||typeof step?.do!=='function')throw Error('Independent audit route unavailable');
 const audit=ports.audit;
 if(['readReceipt','readEvidence','readApproval'].some(k=>typeof audit[k]!=='function'))
  throw Error('Missing independent audit ports');
 const prefix='batch-002-position-'+position+'-audit-';
 const run=(name,fn)=>step.do(prefix+name,once,fn);
 const claim=await run('claim',()=>queue.claimExpected(position));
 const saved=claim?null:await run('recover',()=>queue.readVerified(position));
 if(!claim&&(saved?.kind!=='independent-audit'||saved.position!==position||
   saved.base!==plan.base||saved.reportDigest!==plan.reportDigest))
  throw Error('Invalid recovered independent audit');
 // This path has only authenticated reads, an independent signature check,
 // and one durable completion write. No code proposal or staging port exists.
 const receipt=claim?await run('receipt',()=>audit.readReceipt({approved,position,plan})):saved.receipt;
 const verified=await validateBatch002AuditReceipt({
  approved,position,receipt,
  readEvidence:r=>run('evidence',()=>audit.readEvidence(r)),
  readApproval:ref=>run('signature',()=>audit.readApproval(ref))
 });
 if(claim){
  await run('finish',()=>queue.finish(claim,{
   status:'verified',evidence:JSON.stringify({...verified,receipt})
  }));
 }
 return {status:'verified',position,sha:plan.base};
}
