import {executePilotStep,validatePilot} from './batch-001-executor.mjs';
// Durable queue contract: one claimed task at a time; never replay an uncertain publish.
export async function runPilot({manifest,queue,ports}){
 validatePilot(manifest);
 const claim=await queue.claim('001','mike');
 if(!claim)return {status:'idle'};
 if(claim.batchId!=='001'||claim.client!=='mike'||!Number.isInteger(claim.position)||claim.position<1||claim.position>10||typeof claim.lease!=='string'||!claim.lease)throw Error('Invalid claim');
 try{
 const snapshot=await ports.readDevelopment();
 const result=await executePilotStep({manifest,task:manifest.tasks[claim.position-1],base:snapshot.sha,files:snapshot.files,ports});
 await queue.finish(claim,{status:'verified',evidence:result.evidence});
 return {status:'verified',position:claim.position};
 }catch{
 await queue.finish(claim,{status:'blocked',evidence:'Execution or verification uncertain; reconcile before retry'});
 return {status:'blocked',position:claim.position};
 }
}
