import {createHash} from 'node:crypto';

// Uses the EXISTING private Cloudflare Workflow through an authenticated API port.
// This is a transport adapter only, not a permission grant and not a deploy.
// The caller must already verify the independent grant and register an
// immutable matching Supabase receipt through the protected provisioner.
const ACCOUNT=/^[a-f0-9]{32}$/;
const DIGEST=/^[a-f0-9]{64}$/;
const SHA=/^[a-f0-9]{40}$/;
const ID='alpha-v2-activation-002-v1';
const WORKFLOW='alpha-v2-dynamic-activation';
const canon=x=>Array.isArray(x)?x.map(canon):
 x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canon(x[k])])):x;
const encode=x=>JSON.stringify(canon(x));
const hash=x=>createHash('sha256').update(encode(x)).digest('hex');

export function makeCloudflareWorkflowDispatcher({
 accountId,apiToken,readRegistered,fetcher=fetch,enabled=false
}){
 if(!ACCOUNT.test(accountId??'')||typeof apiToken!=='string'||apiToken.length<12||
  typeof readRegistered!=='function'||typeof fetcher!=='function')
  throw Error('Private Cloudflare transport not configured');
 return async ({instanceId,manifest,manifestDigest})=>{
  if(enabled!==true)throw Error('Private development workflow activation disabled');
  if(instanceId!==ID||manifest?.batchId!=='002'||manifest?.client!=='mike'||
   manifest.policy?.productionAllowed!==false||
   !Array.isArray(manifest.tasks)||manifest.tasks.length<1||manifest.tasks.length>300||
   !DIGEST.test(manifestDigest??'')||hash(manifest)!==manifestDigest)
   throw Error('Cloudflare Workflow activation scope mismatch');
  // Verify a fresh trusted database read BEFORE sending any executable data.
  const registered=await readRegistered('002');
  if(registered?.batchId!=='002'||!SHA.test(registered.approvalCommit??'')||
   encode(registered.manifest)!==encode(manifest)||
   !Array.isArray(registered.tasks)||registered.tasks.length!==manifest.tasks.length)
   throw Error('Cloudflare dispatch missing matching signed Supabase receipt');
  const url='https://api.cloudflare.com/client/v4/accounts/'+accountId+
   '/workflows/'+WORKFLOW+'/instances';
  // The existing Workflow expects the approved manifest itself as event.payload.\n  const payload=manifest;
  const init={method:'POST',redirect:'manual',headers:{
    'Authorization':'Bearer '+apiToken,'Content-Type':'application/json'
  },body:JSON.stringify({instance_id:ID,params:JSON.stringify(payload)})};
  const response=await fetcher(url,init);
  // No generic retry on a failed write. A duplicate must be independently
  // checked and matched to the exact immutable request.
  if(response?.status===409){
   const check=await fetcher(url+'/'+ID,{method:'GET',redirect:'manual',
    headers:{'Authorization':'Bearer '+apiToken}});
   if(check?.status!==200||check.ok!==true)
    throw Error('Cloudflare duplicate instance cannot be independently checked');
   const result=await check.json();
   const event=result?.result?.params;
   let params;
   try{params=typeof event==='string'?JSON.parse(event):event}catch{params=null}
   if(result?.success!==true||params?.batchId!=='002'||
     hash(params)!==manifestDigest||
     encode(params)!==encode(manifest)||
     ['errored','terminated'].includes(result.result?.status))
    throw Error('Cloudflare duplicate execution differs from approved batch');
   return {instanceId:ID,manifestDigest,status:'already-exists'};
  }
  if(response?.status!==200||response.ok!==true)
   throw Error('Cloudflare private Workflow dispatch was not accepted');
  const received=await response.json();
  if(received?.success!==true||received.result?.id!==ID||
   typeof received.result?.workflow_id!=='string'||
   typeof received.result?.version_id!=='string'||
   !['queued','running','paused','complete'].includes(received.result?.status))
   throw Error('Cloudflare Workflow dispatch receipt invalid');
  return {instanceId:ID,manifestDigest,status:'created'};
 };
}
