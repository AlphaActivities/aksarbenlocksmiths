// Separate external requests into durable invocations; never retry uncertain writes.
const once={retries:{limit:0,delay:'1 second'},timeout:'60 seconds'};
export function durableAcceptancePorts({step,transport,batchId,position,standingManifest=null}){
 if(!/^[0-9]{3,12}$/.test(batchId)||!Number.isInteger(position)||position<1||position>300||
    typeof step?.sleep!=='function'||typeof step?.do!=='function'||
    typeof transport?.submit!=='function'||typeof transport?.poll!=='function')throw Error('Invalid durable acceptance context');
 const prefix='dynamic-'+batchId+'-'+position+'-';
 return {
 async testCandidate({base,candidate,digest,position:requested}){
  if(requested!==position)throw Error('Position mismatch');
  const envelope={kind:'alpha-v2-dynamic-test',batchId,client:'mike',position,base,files:candidate,digest,...(standingManifest?{standingManifest}:{})};
  await step.sleep(prefix+'before-submit','65 seconds');
  const request=await step.do(prefix+'submit',once,()=>transport.submit(envelope));
  if(request.base!==base||request.digest!==digest||request.position!==position||!(/^[a-f0-9]{40}$/).test(request.sha??''))throw Error('Submission mismatch');
  for(let i=0;i<20;i++){
   await step.sleep(prefix+'wait-'+i,'65 seconds');
   const result=await step.do(prefix+'poll-'+i,once,()=>transport.poll(request));
   if(result?.state==='pending')continue;
   if(result?.state!=='passed'||result.receipt?.sha!==request.sha||result.receipt?.digest!==digest||result.receipt?.base!==base||result.receipt?.position!==position)throw Error('Acceptance mismatch');
   return result.receipt;
  }
  throw Error('Acceptance polling limit reached');
 }
 };
}
