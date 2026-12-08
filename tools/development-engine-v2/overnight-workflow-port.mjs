import {MAX_OVERNIGHT_ASSIGNMENTS} from './batch-identity.mjs';
// Injectable Cloudflare Workflows transport. Disabled by default.
// Cloudflare WorkflowInstance exposes id and status(), not a signed
// manifestDigest. Existing instances require independent durable receipt.
import {activationInstanceId} from './batch-identity.mjs';
const SAFE=/^\d{3,6}$/;
const SHA=/^[a-f0-9]{64}$/;
export function makeOvernightWorkflowPorts({workflow,readInstanceReceipt,enabled=false}={}){
 if(!workflow||typeof workflow.get!=='function'||typeof workflow.create!=='function'||
  typeof readInstanceReceipt!=='function')
  throw Error('Protected Cloudflare Workflow and durable receipt bindings unavailable');
 return Object.freeze({
  findInstance:async({instanceId})=>{
   if(enabled!==true)throw Error('Overnight workflow scheduling is disabled');
   if(typeof instanceId!=='string'||!/^alpha-v2-activation-\d{3,6}-v1$/.test(instanceId))
    throw Error('Unsafe overnight workflow identity');
   let instance;
   try {instance=await workflow.get(instanceId)}
   catch(error){
    // Never interpret a generic transport error as 404.
    if(error?.code==='INSTANCE_NOT_FOUND')return null;
    throw error;
   }
   if(instance?.id!==instanceId||typeof instance.status!=='function')
    throw Error('Cloudflare Workflow instance identity mismatch');
   const state=await instance.status();
   if(!state||typeof state.status!=='string')
    throw Error('Cloudflare Workflow status unavailable');
   const receipt=await readInstanceReceipt({instanceId});
   if(receipt?.verified!==true||receipt?.instanceId!==instanceId||
    !SHA.test(receipt?.manifestDigest??''))
    throw Error('Independent workflow instance registration receipt missing');
   return {instanceId,manifestDigest:receipt.manifestDigest};
  },
  createInstance:async(input)=>{
   if(enabled!==true)throw Error('Overnight workflow scheduling is disabled');
   if(!SAFE.test(input?.batchId??'')||input.batchId==='002'||
    input.instanceId!==activationInstanceId(input.batchId)||
    !SHA.test(input.manifestDigest??'')||
    !Number.isInteger(input.taskCount)||input.taskCount<1||input.taskCount>MAX_OVERNIGHT_ASSIGNMENTS||
    input.productionAllowed!==false||input.additionalSpend!==0||
    !/^[a-f0-9]{40}$/.test(input.approvalCommit??''))
    throw Error('Unauthorized overnight Cloudflare dispatch request');
   const instance=await workflow.create({
    id:input.instanceId,params:{
     batchId:input.batchId,manifestDigest:input.manifestDigest,
     taskCount:input.taskCount,approvalCommit:input.approvalCommit,
     productionAllowed:false,additionalSpend:0
    }
   });
   if(instance?.id!==input.instanceId||typeof instance.status!=='function')
    throw Error('Cloudflare Workflow creation identity mismatch');
   const state=await instance.status();
   if(!['queued','running'].includes(state?.status))
    throw Error('Cloudflare Workflow creation status mismatch');
   // Echo is the exact digest supplied to the verified create call.
   // It is NOT a reading of original Workflow params.
   return {instanceId:instance.id,manifestDigest:input.manifestDigest,
    status:state.status};
  }
 });
}
