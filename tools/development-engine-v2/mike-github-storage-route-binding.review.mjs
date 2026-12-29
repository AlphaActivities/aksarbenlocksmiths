// Exact bridge from the canonical route's semantic screenshot and distinct
// operation slots to the review-only provider and protected broker contracts.
import {createHash} from 'node:crypto';
import {makeGithubRoutePlanReview} from './mike-github-route-plan.review.mjs';
const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const hex=(x,n=64)=>typeof x==='string'&&x.length===n&&/^[0-9a-f]+$/.test(x);
const need=x=>{if(!x)throw Error('storage route binding held')};
export async function bindGithubStorageRouteReview({plan,phase,width,capture,verifyCapture}){
 need(typeof verifyCapture==='function'&&['before','after'].includes(phase)&&[390,820,1440].includes(width)&&typeof plan?.canonical==='string'&&plan.canonical.length<=100000);
 const p=JSON.parse(plan.canonical);need(sha(p)===plan.digest);
 const reconstructed=makeGithubRoutePlanReview({mode:p.mode,grantDigest:p.grantDigest,nonce:p.nonce,before:p.releases.before,after:p.releases.after,limits:p.limits,pngMaxBytes:p.ops.find(o=>o.kind==='capture-phase').payload.maxBytesEach});
 need(reconstructed.digest===plan.digest);
 const release=p.releases[phase],slot=[390,820,1440].indexOf(width)+1+(phase==='after'?3:0);
 const find=kind=>{const a=p.ops.filter(o=>o.kind===kind&&o.phase===phase&&o.payload.screenshotSlot===slot&&o.payload.width===width);need(a.length===1);return a[0]};
 const write=find('private-create'),read=find('private-read');
 const launch=p.ops.find(o=>o.kind==='capture-phase'&&o.phase===phase);
 need(launch&&launch.slot<write.slot&&write.slot<read.slot&&write.payload.key===read.payload.key&&write.payload.maxBytes===read.payload.maxBytes);
 const c=Object.freeze({...capture});
 need(c?.planDigest===plan.digest&&c.captureOperationDigest===launch.digest&&c.captureLedgerSlot===launch.slot&&c.phase===phase&&c.width===width&&c.height===1000&&c.version===release.version&&c.commit===release.commit&&c.releaseDigest===release.releaseDigest&&c.manifestDigest===release.manifestDigest&&hex(c.sha256)&&hex(c.proofDigest)&&Number.isSafeInteger(c.length)&&c.length>=57&&c.length<=write.payload.maxBytes&&await verifyCapture(c)===true);
 const op=o=>Object.freeze({kind:o.kind,ledgerSlot:o.slot,operationDigest:o.digest});
 const permit=Object.freeze({assignment:'8019',engine:'github-chromium',productionAllowed:false,additionalSpendCents:0,runNonce:p.nonce,grantDigest:p.grantDigest,planDigest:plan.digest,manifestDigest:release.manifestDigest,releaseDigest:release.releaseDigest,captureProofDigest:c.proofDigest,phase,commit:release.commit,version:release.version,width,slot,length:c.length,sha256:c.sha256,writeOperation:op(write),readOperation:op(read)});
 const operations=[write,read].map((o,i)=>{
  const kind=i===0?'storage.write':'storage.readback';
  const descriptor=Object.freeze({kind,planDigest:plan.digest,grantDigest:p.grantDigest,runNonce:p.nonce,releaseDigest:release.releaseDigest,manifestDigest:release.manifestDigest,captureProofDigest:c.proofDigest,phase,commit:release.commit,version:release.version,screenshotSlot:slot,ledgerSlot:o.slot,operationDigest:o.digest,key:o.payload.key,width,length:c.length,sha256:c.sha256,method:i===0?'POST':'GET'});
  return Object.freeze({digest:o.digest,kind,descriptorDigest:sha(descriptor),descriptor});
 });
 return Object.freeze({permit,operations:Object.freeze(operations),reviewOnly:true,executionAuthorized:false});
}
