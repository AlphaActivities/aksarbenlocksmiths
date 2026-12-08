import {WorkerEntrypoint,WorkflowEntrypoint} from 'cloudflare:workers';
import {makePrivateVisualAssetService} from '../../../preview/cloudflare/visual-assets-service.mjs';
import {makeOvernight0800DeploymentReader} from './overnight-0800-deployment-reader.mjs';

const fixturePath='/admin/index.html';
const fixture='<html><head><title>Restricted visual proof</title></head><body>Isolated asset only</body></html>';
const assets=Object.freeze({[fixturePath]:['text/html; charset=utf-8',btoa(fixture)]});
const commit='f'.repeat(40);
export default {fetch:()=>new Response(null,{status:404})};

export class PrivateVisualAssets extends WorkerEntrypoint {
 #service(){return makePrivateVisualAssetService({assets,metadata:this.env.ALPHA_VISUAL_VERSION})}
 readIdentity(){return this.#service().readIdentity()}
 readAsset(input){return this.#service().readAsset(input)}
}

export class VerifyPrivateVisualBinding extends WorkflowEntrypoint {
 async run(event,step) {
  if(event.instanceId!=='alpha-v2-private-visual-transport-proof-v1'||
     typeof event.payload?.expectedVersion!=='string')
   throw Error('Unapproved private visual binding proof');
  return step.do('Prove restricted private browser identity and active version', {
   retries:{limit:0,delay:'1 second'},timeout:'30 seconds'
  }, async()=>{
   const version=event.payload.expectedVersion;
   const binding=this.env.ALPHA_VISUAL_ASSETS;
   const read=makeOvernight0800DeploymentReader({binding,readStagingReceipt:async()=>
    ({state:'verified',sha:commit,version,runId:1})});
   const deployment=await read(commit);
   const html=new TextDecoder().decode((await deployment.readAsset(fixturePath)).body);
   if(html!==fixture)throw Error('Isolated asset mismatch');
   for(const [path,requestedVersion] of [['/api/crm/queue',version],[fixturePath,'stale-version']]){
    let accepted=false;
    try{await binding.readAsset({path,version:requestedVersion});accepted=true}catch{}
    if(accepted)throw Error('Private binding scope unexpectedly accepted');
   }
   await deployment.verifyVersion();
   return {verified:true,version,scope:'private-admin-visual-assets',
    crmDenied:true,staleVersionDenied:true,rehearsal:true};
  });
 }
}
