import {MAX_OVERNIGHT_ASSIGNMENTS} from '../batch-identity.mjs';
// Owner Command Center browser adapter for the existing Supabase Auth session.
// This file is NOT deployed and does not create a public Worker API.
// The caller must provide the user's current Supabase access token after login.
const RPC='/rest/v1/rpc/alpha_v2_overnight_owner_status';
const TRUSTED_SUPABASE_ORIGIN='https://zkmpjxqalntloinlaxmh.supabase.co';
const isCount=x=>Number.isSafeInteger(x)&&x>=0&&x<=MAX_OVERNIGHT_ASSIGNMENTS;
const object=x=>!!x&&typeof x==='object'&&!Array.isArray(x);

export function validateOwnerOvernightSnapshot(data){
 if(!object(data)||data.version!==1||data.batchId!=='0800'||
  data.productionAllowed!==false||data.additionalSpendCents!==0)
  throw Error('Untrusted private overnight owner status');
 if(data.state==='not-registered'){
  if(data.total!==0||data.verified!==0)throw Error('Untrusted private overnight owner status');
  return Object.freeze({batchId:'0800',state:'not-registered',total:0,
   queued:0,running:0,verified:0,retryable:0,blocked:0});
 }
 if(!['disabled','registered'].includes(data.state)||
  !Number.isSafeInteger(data.revision)||data.revision<0||
  ![data.total,data.queued,data.running,data.verified,data.retryable,
   data.blocked].every(isCount)||
  data.total<1||data.total>MAX_OVERNIGHT_ASSIGNMENTS||
  data.total!==data.queued+data.running+data.verified+data.retryable+data.blocked||
  data.running>1||(data.state==='disabled'&&data.running!==0))
  throw Error('Untrusted private overnight owner status');
 return Object.freeze({
  batchId:'0800',state:data.state,total:data.total,
  queued:data.queued,running:data.running,verified:data.verified,
  retryable:data.retryable,blocked:data.blocked,revision:data.revision
 });
}

export async function fetchOwnerOvernightStatus({
 supabaseUrl,publicApiKey,ownerAccessToken,fetcher=fetch
}={}){
 if(typeof supabaseUrl!=='string'||typeof publicApiKey!=='string'||
  !publicApiKey.trim()||typeof ownerAccessToken!=='string'||
  !ownerAccessToken.trim()||typeof fetcher!=='function')
  throw Error('Signed in owner session required');
 let origin;
 try{
  const url=new URL(supabaseUrl);
  if(url.protocol!=='https:'||url.username||url.password||
   url.pathname!=='/'||url.search||url.hash)throw Error();
  origin=url.origin;
  if(origin!==TRUSTED_SUPABASE_ORIGIN)throw Error();
 }catch{throw Error('Trusted Supabase origin required')}
 const response=await fetcher(origin+RPC,{
  method:'POST',redirect:'error',cache:'no-store',
  headers:{apikey:publicApiKey,Authorization:'Bearer '+ownerAccessToken,
   'Content-Type':'application/json'},
  body:'{}'
 });
 if(response?.status===401||response?.status===403)
  throw Error('Signed in owner session required');
 if(response?.status!==200||response.ok!==true)
  throw Error('Private overnight owner status unavailable');
 const data=await response.json();
 if(data===null)throw Error('Signed in owner session required');
 return validateOwnerOvernightSnapshot(data);
}

// Preferred integration with the existing Command Center ownerAuthorizedRpc helper.
// That helper performs session refresh and owner authorization before this call.
// The existing helper must first explicitly allowlist the new read-only RPC name.
export async function fetchOvernightThroughExistingOwnerAuth({authorizedRpc}={}){
 if(typeof authorizedRpc!=='function')
  throw Error('Signed in owner session required');
 const data=await authorizedRpc('alpha_v2_overnight_owner_status',{});
 if(data===null)throw Error('Signed in owner session required');
 return validateOwnerOvernightSnapshot(data);
}
