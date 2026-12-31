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

// Exact transport request descriptor shared between the protected provider and
// dormant SQL scope builder. Do not reserialize this with a different key order.
const providerOrigin='https://zkmpjxqalntloinlaxmh.supabase.co',providerBucket='alpha-v2-mike-evidence';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(x);
export function makeGithubStorageRequestReview(p,kind,userId){
 need(['write','readback'].includes(kind)&&uuid(userId));
 const write=kind==='write',ref=write?p.writeOperation:p.readOperation;
 need(ref?.kind===(write?'private-create':'private-read')&&Number.isSafeInteger(ref.ledgerSlot)&&hex(ref.operationDigest)&&Number.isSafeInteger(p.length)&&p.length>=57&&p.length<=700000);
 const key='review-fresh/'+p.runNonce+'/'+p.phase+'/'+p.commit+'/'+p.version+'/'+p.width+'.png';
 return Object.freeze({kind,method:write?'POST':'GET',url:providerOrigin+'/storage/v1/object/'+(write?'':'authenticated/')+providerBucket+'/'+key,screenshotSlot:p.slot,ledgerSlot:ref.ledgerSlot,planDigest:p.planDigest,grantDigest:p.grantDigest,manifestDigest:p.manifestDigest,releaseDigest:p.releaseDigest,captureProofDigest:p.captureProofDigest,operationDigest:ref.operationDigest,requestBytes:write?p.length:0,responseBytes:write?16384:p.length,userId});
}
// Builds an exact candidate scope row, never a database write, grant, or
// activation. The future restricted installer must independently bind these
// rows to the settled capture proof and actual one-time reservation.
export async function makeGithubStorageScopeReview({plan,phase,width,capture,verifyCapture,captureTerminal,verifyTerminal,writerId,readerId,expiresAt}){
 need(uuid(writerId)&&uuid(readerId)&&writerId!==readerId&&typeof expiresAt==='string'&&Number.isFinite(Date.parse(expiresAt))&&new Date(expiresAt).toISOString()===expiresAt&&Date.parse(expiresAt)>Date.now()&&typeof verifyTerminal==='function'&&verifyTerminal!==verifyCapture);
 const b=await bindGithubStorageRouteReview({plan,phase,width,capture,verifyCapture});
 const p=b.permit,c=Object.freeze({...captureTerminal});
 need(c.status==='independent-operation-success'&&c.planDigest===p.planDigest&&c.slot===capture.captureLedgerSlot&&c.operationDigest===capture.captureOperationDigest&&hex(c.proofDigest)&&await verifyTerminal(c,Object.freeze({...capture}))===true);
 const w=makeGithubStorageRequestReview(p,'write',writerId),r=makeGithubStorageRequestReview(p,'readback',readerId);
 const row=Object.freeze({screenshot_slot:p.slot,plan_digest:p.planDigest,grant_digest:p.grantDigest,run_nonce:p.runNonce,phase:p.phase,commit_sha:p.commit,version:p.version,width:p.width,object_key:b.operations[0].descriptor.key,writer_id:writerId,reader_id:readerId,capture_slot:c.slot,write_slot:w.ledgerSlot,read_slot:r.ledgerSlot,capture_operation_digest:c.operationDigest,capture_terminal_digest:c.proofDigest,capture_proof_digest:p.captureProofDigest,manifest_digest:p.manifestDigest,release_digest:p.releaseDigest,png_digest:p.sha256,png_bytes:p.length,write_operation_digest:w.operationDigest,read_operation_digest:r.operationDigest,write_request_digest:sha(w),read_request_digest:sha(r),expires_at:expiresAt,revoked:false});
 return Object.freeze({row,scopeDigest:sha(row),reviewOnly:true,executionAuthorized:false,providerEvidence:false});
}
