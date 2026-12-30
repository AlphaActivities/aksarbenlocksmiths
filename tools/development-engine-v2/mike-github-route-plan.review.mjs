// Standalone disposable route contract. No live network, Cloudflare workflow,
// Browser Run, deployment or production credentials. Does not authorize execution.
import {createHash} from 'node:crypto';
const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const need=x=>{if(!x)throw Error('github route review held')};
const hex=(x,n)=>typeof x==='string'&&x.length===n&&/^[a-f0-9]+$/.test(x);
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
const pins={before:'5881856e33b53e849c36d0ba1b9c598ed49f4388',after:'d39a24009d420f00e1d9bc6b0715f4a326a32069'};
export const meters=Object.freeze(['databaseBytes','storageBytes','requests','workflowSteps','browserMs','egressBytes','workflowStateBytes']);
export const ceilings=Object.freeze([5000000,5000000,100,0,0,10000000,0]);
const localCeiling=Object.freeze({wallMs:120000,cpuUsec:120000000,memoryBytes:1073741824,pids:256,scratchBytes:12000000});
const kinds=Object.freeze(['deployment-proof','service-identity','asset-read','capture-phase','private-create','private-read','staging-promotion','receipt-review']);
const vector=(db,storage,requests,egress)=>[db,storage,requests,0,0,egress,0];
const sum=(a,b)=>a.map((x,i)=>x+b[i]);
const safe=(x,n)=>Number.isSafeInteger(x)&&x>=0&&x<=n;
function phaseData(r,phase){
 need(r?.commit===pins[phase]&&uuid(r.version)&&hex(r.releaseDigest,64)&&hex(r.manifestDigest,64)&&Array.isArray(r.assets)&&r.assets.length>=1&&r.assets.length<=8);
 const assets=r.assets.map(a=>{need((a.path==='/admin/index.html'||/^\/assets\/[A-Za-z0-9_-]{1,120}\.(css|js)$/.test(a.path))&&hex(a.sha256,64)&&safe(a.length,1000000)&&a.length>0);return {path:a.path,sha256:a.sha256,length:a.length}});
 need(assets.filter(a=>a.path==='/admin/index.html').length===1&&new Set(assets.map(a=>a.path)).size===assets.length&&assets.reduce((n,a)=>n+a.length,0)<=3000000&&sha(assets)===r.manifestDigest);
 return {commit:r.commit,version:r.version,releaseDigest:r.releaseDigest,manifestDigest:r.manifestDigest,assets};
}
export function makeGithubRoutePlanReview({mode,grantDigest,nonce,before,after,limits,pngMaxBytes}){
 need(mode==='disposable-route-review-only'&&hex(grantDigest,64)&&hex(nonce,64)&&Array.isArray(limits)&&limits.length===7&&limits.every((v,i)=>safe(v,ceilings[i]))&&Number.isSafeInteger(pngMaxBytes)&&pngMaxBytes>=57&&pngMaxBytes<=700000);
 const releases={before:phaseData(before,'before'),after:phaseData(after,'after')};need(releases.before.version!==releases.after.version);
 const ops=[];let totals=vector(0,0,0,0);
 function add(kind,phase,payload,budget,local=null){need(kinds.includes(kind));const operation={slot:ops.length+1,kind,phase,payload,budget,local};totals=sum(totals,budget);ops.push({...operation,digest:sha({grantDigest,nonce,operation})})}
 // Provisional upper bounds include media bytes and bounded response/metadata.
 // They are planning values, NOT verified provider availability or exact billing.
 // DB journaling, independent observations, credential and control plane costs
 // are reserved separately per operation; live endpoint envelope is still open.
 function identity(phase,tag){add('deployment-proof',phase,{tag},vector(12000,0,2,24000));add('service-identity',phase,{tag},vector(12000,0,2,12000))}
 for(const phase of ['before','after']){
  const r=releases[phase];
  if(phase==='after')add('staging-promotion',phase,{from:releases.before.version,to:r.version,commit:r.commit},vector(24000,0,4,64000));
  identity(phase,'opening');
  for(const [i,a] of r.assets.entries()){add('asset-read',phase,a,vector(12000,0,2,a.length+16000));identity(phase,'after-'+(i+1))}
  add('capture-phase',phase,{widths:[390,820,1440],version:r.version,commit:r.commit,maxBytesEach:pngMaxBytes},vector(16000,0,1,16000),{...localCeiling,wallMs:60000,cpuUsec:60000000});
  // Never retain capture bytes until fresh deployment and named-service checks
  // independently settle under their own reserved operations after browser closure.
  identity(phase,'post-capture');
  for(const [i,width] of [390,820,1440].entries()){
   const screenshotSlot=i+1+(phase==='after'?3:0);
   const payload={screenshotSlot,width,version:r.version,commit:r.commit,key:'review-fresh/'+nonce+'/'+phase+'/'+r.commit+'/'+r.version+'/'+width+'.png',maxBytes:pngMaxBytes};
   add('private-create',phase,payload,vector(12000,pngMaxBytes,2,pngMaxBytes+24000));
   add('private-read',phase,payload,vector(12000,0,2,pngMaxBytes+24000));
  }
 }
 add('receipt-review','after',{assignment:'8019',screenshots:6},vector(24000,0,2,24000));
 need(totals.every((v,i)=>v<=limits[i])&&ops.length<=64);
 const plan={mode,assignment:'8019',engine:'github-chromium',executionAuthorized:false,additionalSpendCents:0,grantDigest,nonce,releases,limits:[...limits],totals,localCeiling,ops};
 return Object.freeze({digest:sha(plan),canonical:JSON.stringify(plan)});
}
// Every operation independently obtains a durable reservation before its effect,
// observes that committed reservation, and must be terminally reconciled by a
// different authority before the next operation. No retries, no auto-fallback.
// Actual provider ports and independent signatures are intentionally not supplied.
export function makeGithubRouteControllerReview({plan,verifyPlan,reservePlan,claim,observe,verifyLease,effects,terminal,verifyTerminal}){
 need([verifyPlan,reservePlan,claim,observe,verifyLease,terminal,verifyTerminal].every(f=>typeof f==='function')&&kinds.every(k=>typeof effects?.[k]==='function'));
 const p=JSON.parse(plan.canonical);need(sha(p)===plan.digest&&p.mode==='disposable-route-review-only'&&p.executionAuthorized===false);
 const expected=makeGithubRoutePlanReview({mode:p.mode,grantDigest:p.grantDigest,nonce:p.nonce,before:p.releases.before,after:p.releases.after,limits:p.limits,pngMaxBytes:p.ops.find(o=>o.kind==='capture-phase').payload.maxBytesEach});need(expected.digest===plan.digest);
 let attempted=false;
 return async()=>{
  need(!attempted);attempted=true;
  try{
   need(await verifyPlan(plan)===true&&await reservePlan(plan)===true);
   for(const o of p.ops){
    const ticket=Object.freeze({planDigest:plan.digest,grantDigest:p.grantDigest,slot:o.slot,operationDigest:o.digest,budget:Object.freeze([...o.budget])});
    need(await verifyLease(ticket)===true&&await claim(ticket)===true);
    const observed=await observe(ticket);
    need(observed?.status==='persistent-reservation-observed'&&observed.planDigest===ticket.planDigest&&observed.operationDigest===ticket.operationDigest&&observed.slot===o.slot&&observed.hold===true);
    need(await verifyLease(ticket)===true);
    const result=await effects[o.kind](Object.freeze(JSON.parse(JSON.stringify(o))),ticket,Object.freeze({...observed}));
    const proof=await terminal(ticket,result);
    need(proof?.status==='independent-operation-success'&&proof.slot===o.slot&&proof.operationDigest===o.digest&&proof.planDigest===plan.digest&&hex(proof.proofDigest,64)&&await verifyTerminal(ticket,proof)===true);
   }
   return Object.freeze({status:'fixture-sequence-complete',operations:p.ops.length,executionAuthorized:false,providerEvidence:false,receiptIssued:false});
  }catch{return Object.freeze({status:'hold',executionAuthorized:false,retry:false,receiptIssued:false})}
 };
}
