// An injectable Cloudflare Workflows transport adapter.
// No direct use of Cloudflare tokens, no public HTTP routes, no scheduling.
// Uses the separately signed grant and durable manifest dispatcher.
import {activationInstanceId} from './batch-identity.mjs';
const SAFE=/^\d{3,6}$/;
const SHA=/^[a-f0-9]{64}$/;
export function makeOvernightWorkflowPorts({workflow,enabled=false}={}){
 if(!workflow||typeof workflow.get!=='function'||typeof workflow.create!=='function')
  throw Error('Protected Cloudflare workflow binding unavailable');
 return Object.freeze({
  findInstance:async({instanceId})=>{
   if(enabled!==true)throw Error('Overnight workflow scheduling is disabled');
   if(typeof instanceId!=='string'||!/^alpha-v2-activation-\d{3,6}-v1$/.test(instanceId))
    throw Error('Unsafe overnight workflow identity');
   try{
    const current=await workflow.get(instanceId);
    if(!current)return null;
    if(current.id!==instanceId||!SHA.test(current.manifestDigest??''))
     throw Error('Cloudflare workflow instance identity mismatch');
    return {instanceId:current.id,manifestDigest:current.manifestDigest};
   }catch(error){
    // Only an explicit, typed "not found" result is safe to treat as absent.
    if(error?.code==='INSTANCE_NOT_FOUND')return null;
    throw error;
   }
  },
  createInstance:async(input)=>{
   if(enabled!==true)throw Error('Overnight workflow scheduling is disabled');
   if(!SAFE.test(input?.batchId??'')||input.batchId==='002'||
    input.instanceId!==activationInstanceId(input.batchId)||
    !SHA.test(input.manifestDigest??'')||
    !Number.isInteger(input.taskCount)||input.taskCount<1||input.taskCount>300||
    input.productionAllowed!==false||input.additionalSpend!==0||
    !/^[a-f0-9]{40}$/.test(input.approvalCommit??''))
    throw Error('Unauthorized overnight Cloudflare dispatch request');
   // Workflow service must enforce the immutable ID and atomic uniqueness.
   const instance=await workflow.create({
    id:input.instanceId,params:{
     batchId:input.batchId,manifestDigest:input.manifestDigest,
     taskCount:input.taskCount,approvalCommit:input.approvalCommit,
     productionAllowed:false,additionalSpend:0
    }
   });
   if(instance?.id!==input.instanceId||!SHA.test(instance?.manifestDigest??'')||
    instance.manifestDigest!==input.manifestDigest||
    !['queued','running'].includes(instance?.status))
    throw Error('Cloudflare workflow creation evidence mismatch');
   return {instanceId:instance.id,manifestDigest:instance.manifestDigest,
    status:instance.status};
  }
 });
}
