// Review-only route effects for the trusted controller. Not an HTTP endpoint,
// not an OIDC grant, no real provider credentials or activation.
// Deployment proof and named service identity are distinct ledger operations.
import {createHash} from 'node:crypto';
import {makeGithubRoutePlanReview} from './mike-github-route-plan.review.mjs';
import {readBoundedServiceAssetReview} from './mike-github-service-assets.review.mjs';
const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const need=x=>{if(!x)throw Error('route asset effect held')};
const scope='private-admin-visual-assets',worker='aksarben-admin-review';
export function makeRouteAssetEffectsReview({plan,mode,binding,readVerifiedDeployment,verifyPermit}){
 need(mode==='disposable-route-review-only'&&binding&&[binding.readIdentity,binding.readAsset,readVerifiedDeployment,verifyPermit].every(f=>typeof f==='function'));
 const p=JSON.parse(plan.canonical);
 const canonical=makeGithubRoutePlanReview({mode:p.mode,grantDigest:p.grantDigest,nonce:p.nonce,before:p.releases.before,after:p.releases.after,limits:p.limits,pngMaxBytes:p.ops.find(o=>o.kind==='capture-phase').payload.maxBytesEach});
 need(canonical.digest===plan.digest&&canonical.canonical===plan.canonical);
 const maps=new Map(['before','after'].map(phase=>[phase,new Map()]));
 const completed=new Set(),attempted=new Set();
 const relevant=new Set(['deployment-proof','service-identity','asset-read','capture-phase']);
 async function admit(kind,o,t,observed){
  const expected=p.ops[o?.slot-1];
  need(expected?.kind===kind&&relevant.has(kind)&&sha(expected)===sha(o)&&!attempted.has(o.slot));
  need(t?.planDigest===plan.digest&&t.grantDigest===p.grantDigest&&t.slot===o.slot&&t.operationDigest===o.digest&&sha(t.budget)===sha(o.budget));
  need(observed?.status==='persistent-reservation-observed'&&observed.planDigest===plan.digest&&observed.operationDigest===o.digest&&observed.slot===o.slot&&observed.hold===true);
  need(p.ops.filter(x=>x.slot<o.slot&&relevant.has(x.kind)).every(x=>completed.has(x.slot)));
  attempted.add(o.slot); // ambiguous outcome cannot be retried even locally
  need(await verifyPermit(Object.freeze({planDigest:plan.digest,grantDigest:p.grantDigest,slot:o.slot,operationDigest:o.digest,kind,phase:o.phase}))===true);
  const r=p.releases[o.phase];
  return Object.freeze({commit:r.commit,version:r.version,releaseDigest:r.releaseDigest,manifestDigest:r.manifestDigest});
 }
 function done(o,data){completed.add(o.slot);return Object.freeze({reviewOnly:true,providerEvidence:false,executionAuthorized:false,slot:o.slot,operationDigest:o.digest,...data})}
 const effects={
  'deployment-proof':async(o,t,obs)=>{
   const r=await admit('deployment-proof',o,t,obs),d=await readVerifiedDeployment(r);
   need(d?.worker===worker&&d.percentage===100&&d.active===true&&d.commit===r.commit&&d.version===r.version&&d.releaseDigest===r.releaseDigest&&d.manifestDigest===r.manifestDigest&&d.deploymentReceiptVerified===true);
   return done(o,{release:r,tag:o.payload.tag});
  },
  'service-identity':async(o,t,obs)=>{
   const r=await admit('service-identity',o,t,obs),previous=p.ops[o.slot-2];
   need(previous?.kind==='deployment-proof'&&previous.phase===o.phase&&previous.payload.tag===o.payload.tag&&completed.has(previous.slot));
   const identity=await binding.readIdentity();
   need(identity?.scope===scope&&identity.version===r.version);
   return done(o,{release:r,tag:o.payload.tag});
  },
  'asset-read':async(o,t,obs)=>{
   const r=await admit('asset-read',o,t,obs),a=p.ops[o.slot-1].payload,map=maps.get(o.phase),previous=p.ops[o.slot-2];
   need(previous?.kind==='service-identity'&&previous.phase===o.phase&&completed.has(previous.slot)&&!map.has(a.path));
   const response=await binding.readAsset(Object.freeze({path:a.path,version:r.version}));
   const bounded=await readBoundedServiceAssetReview(response,a,r.version);
   // The shared helper has already checked exact length and SHA256.
   const bytes=Buffer.from(await bounded.arrayBuffer());need(bytes.length===a.length);
   map.set(a.path,{type:bounded.headers.get('content-type'),bytes});
   return done(o,{path:a.path,length:a.length,sha256:a.sha256});
  }
 };
 // Call only as the canonical capture-phase effect, after all individual
 // asset operations have been settled by the route controller. No browser
 // action here. Returned copies are confined to the trusted capture adapter.
 async function takeCaptureInputs(o,t,obs){
  const r=await admit('capture-phase',o,t,obs),map=maps.get(o.phase);
  need(map.size===p.releases[o.phase].assets.length);
  const previous=p.ops[o.slot-2];need(previous?.kind==='service-identity'&&previous.phase===o.phase&&completed.has(previous.slot));
  completed.add(o.slot);
  return Object.freeze({reviewOnly:true,providerEvidence:false,executionAuthorized:false,release:r,readAsset(path){const a=map.get(path);need(a);return Object.freeze({type:a.type,body:Buffer.from(a.bytes)})}});
 }
 return Object.freeze({effects:Object.freeze(effects),takeCaptureInputs});
}
