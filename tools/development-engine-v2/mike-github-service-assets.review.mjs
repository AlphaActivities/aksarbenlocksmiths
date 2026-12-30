// Review bridge for the existing named PrivateVisualAssets service binding.
// It cannot be used as public HTTP endpoint or as release/activation evidence.
import {createHash} from 'node:crypto';
import {makeVersionAssetReview} from './mike-github-version-assets.review.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const need=x=>{if(!x)throw Error('private service release review held')};
const scope='private-admin-visual-assets',worker='aksarben-admin-review';
const type=p=>p.endsWith('.html')?'text/html':p.endsWith('.css')?'text/css':'application/javascript';
export function makePrivateServiceAssetsReview({mode,release,manifest,binding,readVerifiedDeployment,verifyPermit,predebit}){
 need(mode==='provider-contract-review-only'&&binding&&[binding.readIdentity,binding.readAsset,readVerifiedDeployment,verifyPermit,predebit].every(f=>typeof f==='function'));
 const pinned=Object.freeze({...release});
 const entries=manifest.map(a=>Object.freeze({path:a.path,sha256:a.sha256,length:a.length}));
 const admit=(request)=>predebit(Object.freeze({...request,worker,release:pinned}));
 let ordinal=0;
 // The actual Worker RPC reports only scope + version. Commit, release
 // digest and active deployment must come from separate verified evidence.
 const open=makeVersionAssetReview({mode:'disposable-fixture-only',release:pinned,manifest:entries,verifyPermit,
  predebit:op=>admit({...op,route:op.kind==='identity'?'independent-deployment-reader':'named-private-service-asset'}),
  readIdentity:async()=>{
   const d=await readVerifiedDeployment(pinned);
   need(d?.worker===worker&&d.percentage===100&&d.active===true&&d.commit===pinned.commit&&d.version===pinned.version&&d.releaseDigest===pinned.releaseDigest&&d.manifestDigest===pinned.manifestDigest&&d.deploymentReceiptVerified===true);
   need(await verifyPermit(pinned)===true&&await admit({kind:'identity',route:'named-private-service-identity',slot:++ordinal})===true);
   const identity=await binding.readIdentity();
   need(identity?.scope===scope&&identity.version===pinned.version);
   return {scope,version:d.version,commit:d.commit,releaseDigest:d.releaseDigest,active:true};
  },
  readAsset:async({path,version})=>{
   const a=entries.find(x=>x.path===path);need(a&&version===pinned.version);
   const res=await binding.readAsset({path,version});
   return readBoundedServiceAssetReview(res,a,version);
  }});
 return async()=>{
  const assets=await open();
  return Object.freeze({...assets,transport:'named-service-rpc-review',lengthSource:'bounded-digest-verified-local-bytes',providerEvidence:false,executionAuthorized:false});
 };
}

// Shared bounded RPC reader; callers must admit and pin the operation first.
export async function readBoundedServiceAssetReview(res,a,version){
 const path=a.path;
   // Native RPC Response may omit Content-Length. Never invent a provider
   // claim: derive length locally only after a bounded exact digest check.
   try{
    need(res?.status===200&&res.redirected===false&&res.headers?.get('x-alpha-visual-version')===version&&res.headers.get('content-type')?.split(';')[0].trim()===type(path)&&res.headers.get('content-encoding')===null&&res.body);
    const declared=res.headers.get('content-length');need(declared===null||declared===String(a.length));
    const reader=res.body.getReader(),bytes=Buffer.alloc(a.length);let n=0,complete=false;
    try{while(true){const {done,value}=await reader.read();if(done){complete=true;break}need(value instanceof Uint8Array&&value.length<=a.length-n);bytes.set(value,n);n+=value.length}}finally{if(!complete)await reader.cancel().catch(()=>{});reader.releaseLock()}
    need(n===a.length&&sha(bytes)===a.sha256);
    return new Response(bytes,{headers:{'content-type':type(path),'x-alpha-visual-version':version,'content-length':String(n)}});
   }catch{try{await res?.body?.cancel()}catch{}throw Error('private service asset review held')}
}
