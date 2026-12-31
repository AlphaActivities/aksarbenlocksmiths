// Disposable review connector only. Uses exact existing canonical-plan,
// PNG decoder and storage permit binder. No provider effects or credentials.
import {createHash} from 'node:crypto';
import {makeGithubRoutePlanReview} from '../../mike-github-route-plan.review.mjs';
import {bindGithubStorageRouteReview} from '../../mike-github-storage-route-binding.review.mjs';
import {decodeMikePngPixels} from '../../mike-png-pixels.review.mjs';
const H=/^[a-f0-9]{64}$/;
const W=[390,820,1440];
const sha=x=>createHash('sha256').update(x).digest('hex');
const digest=x=>sha(JSON.stringify(x));
const need=x=>{if(!x)throw Error('capture slot binding held')};
const trusted=new WeakMap();
function planValue(plan){
 need(typeof plan?.canonical==='string'&&plan.canonical.length<=100000&&H.test(plan.digest));
 const p=JSON.parse(plan.canonical);
 need(digest(p)===plan.digest&&p.mode==='disposable-route-review-only'&&p.executionAuthorized===false);
 const rebuilt=makeGithubRoutePlanReview({mode:p.mode,grantDigest:p.grantDigest,nonce:p.nonce,before:p.releases.before,after:p.releases.after,limits:p.limits,pngMaxBytes:p.ops.find(o=>o.kind==='capture-phase').payload.maxBytesEach});
 need(rebuilt.digest===plan.digest&&rebuilt.canonical===plan.canonical);
 return p;
}
export async function bindCapturedPhaseReview({plan,phase,capturedPhase,verifyClosedCapture}){
 need(['before','after'].includes(phase)&&typeof verifyClosedCapture==='function');
 const p=planValue(plan),r=p.releases[phase],ops=p.ops.filter(o=>o.kind==='capture-phase'&&o.phase===phase);
 need(ops.length===1);const op=ops[0],c=capturedPhase;
 need(c?.phase===phase&&c.planDigest===plan.digest&&c.operationDigest===op.digest&&c.ledgerSlot===op.slot&&H.test(c.closureProofDigest)&&Array.isArray(c.files)&&c.files.length===3);
 // Snapshot all metadata and bytes before any await; no use of caller buffers later.
 const closureProofDigest=c.closureProofDigest;
 const files=c.files.map(f=>{
  need(W.includes(f?.width)&&f.height===1000&&f.bytes instanceof Uint8Array&&f.bytes.length>=57&&f.bytes.length<=op.payload.maxBytesEach&&H.test(f.sha256)&&H.test(f.pixelDigest)&&H.test(f.proofDigest));
  return {width:f.width,height:f.height,bytes:Buffer.from(f.bytes),sha256:f.sha256,pixelDigest:f.pixelDigest,proofDigest:f.proofDigest};
 });
 need(new Set(files.map(f=>f.width)).size===3&&new Set(files.map(f=>f.proofDigest)).size===3);
 files.sort((a,b)=>a.width-b.width);
 const rows=[];
 for(const f of files){
  need(sha(f.bytes)===f.sha256);
  const decoded=await decodeMikePngPixels(f.bytes);
  need(decoded.decoded===true&&decoded.complete===true&&decoded.width===f.width&&decoded.height===1000&&decoded.pixelDigest===f.pixelDigest);
  rows.push(Object.freeze({width:f.width,height:1000,length:f.bytes.length,sha256:f.sha256,pixelDigest:f.pixelDigest,proofDigest:f.proofDigest}));
 }
 // Callback is a trusted host verification port. It must independently verify
 // signed closure, actual file metadata and each proof, not renderer assertions.
 const observation=Object.freeze({phase,planDigest:plan.digest,operationDigest:op.digest,ledgerSlot:op.slot,closureProofDigest,files:Object.freeze(rows)});
 need(await verifyClosedCapture(observation)===true);
 const results=[];
 for(let i=0;i<files.length;i++){
  const f=files[i],row=rows[i];
  const capture=Object.freeze({planDigest:plan.digest,captureOperationDigest:op.digest,captureLedgerSlot:op.slot,phase,width:f.width,height:1000,version:r.version,commit:r.commit,releaseDigest:r.releaseDigest,manifestDigest:r.manifestDigest,sha256:f.sha256,length:row.length,proofDigest:f.proofDigest});
  // Existing upstream binder owns permit/descriptor construction, not this adapter.
  const bound=await bindGithubStorageRouteReview({plan,phase,width:f.width,capture,verifyCapture:async meta=>JSON.stringify(meta)===JSON.stringify(capture)});
  need(bound.reviewOnly===true&&bound.executionAuthorized===false);
  const item=Object.freeze({permit:bound.permit,operations:bound.operations,pixelDigest:f.pixelDigest,get bytes(){return Buffer.from(f.bytes)}});
  trusted.set(item,{phase,planDigest:plan.digest,closureProofDigest,width:f.width,pixelDigest:f.pixelDigest,sha256:f.sha256});
  results.push(item);
 }
 return Object.freeze(results);
}
export function verifySixBoundCapturesReview(before,after){
 need(Array.isArray(before)&&Array.isArray(after)&&before.length===3&&after.length===3);
 const a=[...before,...after],records=a.map(x=>{const v=trusted.get(x);need(v);return v});
 need(records.every(v=>v.planDigest===records[0].planDigest)&&records.slice(0,3).every(v=>v.phase==='before'&&v.closureProofDigest===records[0].closureProofDigest)&&records.slice(3).every(v=>v.phase==='after'&&v.closureProofDigest===records[3].closureProofDigest)&&records[0].closureProofDigest!==records[3].closureProofDigest);
 need(W.every((w,i)=>records[i].width===w&&records[i+3].width===w&&records[i].pixelDigest!==records[i+3].pixelDigest));
 const ops=a.flatMap(x=>x.operations);
 need(ops.length===12&&new Set(ops.map(o=>o.digest)).size===12&&new Set(ops.map(o=>o.descriptor.ledgerSlot)).size===12&&new Set(a.map(x=>x.permit.slot)).size===6);
 return Object.freeze({reviewOnly:true,executionAuthorized:false,receiptIssued:false,planDigest:records[0].planDigest,semanticSlots:6,operationSlots:12,distinctDecodedPairs:3});
}
