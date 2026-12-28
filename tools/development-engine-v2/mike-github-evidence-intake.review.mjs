// Disposable fixture orchestration only. Not imported by the Worker or any live workflow.
// No authority to launch, settle, release, retry, or publish a receipt.
import {createHash} from 'node:crypto';
import {decodeMikePngPixels} from './mike-png-pixels.review.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
const hex=(x,n=64)=>typeof x==='string'&&x.length===n&&/^[a-f0-9]+$/.test(x);
const widths=[390,820,1440];
const pins={before:'5881856e33b53e849c36d0ba1b9c598ed49f4388',after:'d39a24009d420f00e1d9bc6b0715f4a326a32069'};
const caps=[5000000,5000000,100,30,120000,10000000,1000000];
const verdict=state=>Object.freeze({state,reviewOnly:true,hold:true,retry:false,acceptedEvidence:false,executionAuthorized:false,activationAuthorized:false});
const require=v=>{if(!v)throw Error('fixture intake denied')};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function snapshot(p){
 require(p?.mode==='disposable-fixture-only'&&p.assignment==='8019'&&p.engine==='github-chromium'&&p.additionalSpendCents===0&&p.productionAllowed===false&&p.customerDataAccess===false);
 require(hex(p.grantDigest)&&hex(p.manifestDigest)&&hex(p.releaseDigest)&&hex(p.proofDigest)&&hex(p.operationDigest)&&hex(p.runNonce)&&hex(p.sha256));
 require(['before','after'].includes(p.phase)&&hex(p.commit,40)&&p.commit===pins[p.phase]&&/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(p.version)&&widths.includes(p.width)&&p.slot===widths.indexOf(p.width)+1+(p.phase==='after'?3:0));
 require(typeof p.runId==='string'&&/^\d+$/.test(p.runId)&&typeof p.checkRunId==='string'&&/^\d+$/.test(p.checkRunId)&&Number.isSafeInteger(p.length)&&p.length>=57&&p.length<=700000);
 require(Array.isArray(p.budget)&&p.budget.length===7&&p.budget.every((x,i)=>Number.isSafeInteger(x)&&x>=0&&x<=caps[i])&&p.budget[0]>0&&p.budget[1]>=p.length&&p.budget[2]>=2&&p.budget[3]>0&&p.budget[4]===0&&p.budget[5]>=p.length&&p.budget[6]>0);
 // One semantic slot, bound to a unique protected run. Never the historical path.
 return Object.freeze({...p,budget:Object.freeze([...p.budget]),key:'review-fresh/'+p.runNonce+'/'+p.phase+'/'+p.commit+'/'+p.version+'/'+p.width+'.png'});
}
export function makeGithubEvidenceIntakeReview({permit,verifyToken,verifyPermit,claimAndDebit,observeDebit,auditDebit,putIfAbsent}){
 const p=snapshot(permit);
 require([verifyToken,verifyPermit,claimAndDebit,observeDebit,auditDebit,putIfAbsent].every(f=>typeof f==='function'));
 const ticket=Object.freeze({kind:'debit',scope:'mike:8019:disposable',releaseDigest:p.releaseDigest,proofDigest:p.proofDigest,grantDigest:p.grantDigest,manifestDigest:p.manifestDigest,slot:p.slot,operationDigest:p.operationDigest,budget:p.budget});
 const args=Object.freeze({grantDigest:p.grantDigest,manifestDigest:p.manifestDigest,slot:p.slot,operationDigest:p.operationDigest});
 let attempted=false;
 return async ({token,contentType,contentLength,body}={})=>{
  if(attempted)return verdict('held_for_reconciliation');
  let started=false;
  try{
   const identity=verifyToken(token);
   require(identity?.runId===p.runId&&identity.attempt==='1'&&identity.checkRunId===p.checkRunId&&typeof identity.jti==='string'&&/^[A-Za-z0-9_-]{16,128}$/.test(identity.jti));
   require(contentType==='image/png'&&contentLength===p.length&&typeof body?.[Symbol.asyncIterator]==='function');
   require(await verifyPermit(p,identity)===true);
   // Mark before awaiting an uncertain durable claim. Never retry even if it throws.
   if(attempted)return verdict('held_for_reconciliation');
   attempted=true;started=true;
   const debit=await claimAndDebit(Object.freeze({...args,releaseDigest:p.releaseDigest,runNonce:p.runNonce,runId:p.runId,checkRunId:p.checkRunId,jtiDigest:hash(identity.jti)}));
   require(debit?.status==='fixture-result'&&debit.result===true&&debit.reviewOnly===true&&debit.hold===true&&debit.executionAuthorized===false&&debit.activationAuthorized===false);
   const evidence=await observeDebit(ticket);
   const observed=await auditDebit(ticket,evidence);
   require(observed?.status==='persistent-debit-observed'&&observed.hold===true&&observed.retry===false&&observed.executionAuthorized===false&&observed.terminalProof===false);
   // Body is not iterated or written to storage before independent debit observation.
   require(same(verifyToken(token),identity)&&await verifyPermit(p,identity)===true);
   const bytes=Buffer.alloc(p.length);let n=0;
   for await(const chunk of body){
    require(chunk instanceof Uint8Array&&chunk.length<=p.length-n);
    bytes.set(chunk,n);n+=chunk.length;
   }
   require(n===p.length&&hash(bytes)===p.sha256);
   const png=await decodeMikePngPixels(bytes);
   require(png.decoded===true&&png.complete===true&&png.width===p.width&&png.height===1000);
   require(same(verifyToken(token),identity)&&await verifyPermit(p,identity)===true);
   require(await putIfAbsent(Object.freeze({key:p.key,bytes,sha256:p.sha256,createOnly:true}))===true);
   // A successful write is not independent readback, closure, or accepted evidence.
   return verdict('awaiting_independent_readback');
  }catch{return verdict(started?'held_for_reconciliation':'denied')}
 };
}
