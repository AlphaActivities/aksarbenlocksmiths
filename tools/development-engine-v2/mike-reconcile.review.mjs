// Detached historical audit. No issuer, finish, retry or authorization capability.
import {digestReviewValue} from './mike-fixed-rpc-mediation.review.mjs';
import {snapshotReviewPlan,reviewPlanDigest,reviewEvidenceBytes} from './mike-persistent-rpc-proof.review.mjs';
const names=['scope','grantDigest','manifestDigest','releaseDigest','slot','nonce','challengeDigest','proofDigest'];
const exact=(x,k)=>x && Object.getPrototypeOf(x)===Object.prototype &&
 Reflect.ownKeys(x).length===k.length && k.every(key=>Object.hasOwn(x,key)&&Object.getOwnPropertyDescriptor(x,key).enumerable&&Object.hasOwn(Object.getOwnPropertyDescriptor(x,key),'value'));
const hex=(x,n=64)=>typeof x==='string'&&x.length===n&&/^[0-9a-f]+$/.test(x);
const raw=x=>Uint8Array.from(x.match(/../g),b=>parseInt(b,16));
const verdict=status=>Object.freeze({status,hold:true,reviewOnly:true,retry:false,executionAuthorized:false,activationAuthorized:false});
const closed=verdict('unresolved');
export const observationSql='SELECT engine_v2_mike_rpc_replay_fixture.observe_attempt($1::text,$2::text,$3::text,$4::integer,$5::text,$6::text,$7::text) AS observation';
export async function makeReconciler({plan,manifestDigest,receiptKeyHex,readOnlyTransaction,mode}){
 if(mode!=='disposable-fixture-only'||!hex(receiptKeyHex)||typeof readOnlyTransaction!=='function')throw Error('fixture configuration');
 const fixed=snapshotReviewPlan(plan);
 if(await reviewPlanDigest(fixed)!==manifestDigest)throw Error('manifest mismatch');
 const key=await crypto.subtle.importKey('raw',raw(receiptKeyHex),'Ed25519',false,['verify']);
 return async (attempt,envelope)=>{
  try{
   if(!exact(attempt,names))return closed;
   const a=Object.freeze({...attempt});
   if(a.scope!==fixed.scope||a.manifestDigest!==manifestDigest||a.grantDigest!==fixed.grantDigest||
      a.releaseDigest!==fixed.releaseDigest||!Number.isInteger(a.slot)||a.slot<1||a.slot>fixed.steps.length||
      ![a.nonce,a.challengeDigest,a.proofDigest].every(x=>hex(x)))return closed;
   let receipt=null;
   if(envelope!=null){
    const payload={...a,resultDigest:fixed.steps[a.slot-1].resultDigest};
    if(!exact(envelope,['payload','issuedAt','expiresAt','signature'])||!exact(envelope.payload,Object.keys(payload))||
       !Object.keys(payload).every(k=>payload[k]===envelope.payload[k]))return closed;
    const {issuedAt,expiresAt,signature}=envelope;
    if(!hex(signature,128)||!Number.isSafeInteger(issuedAt)||issuedAt<0||issuedAt>Date.now()||
       !Number.isSafeInteger(expiresAt)||expiresAt<=issuedAt||expiresAt-issuedAt>5000)return closed;
    // Historical receipts can be expired. Never issue a fresh credential from them.
    if(!await crypto.subtle.verify('Ed25519',key,raw(signature),reviewEvidenceBytes('commit',payload,issuedAt,expiresAt)))return closed;
    receipt=await digestReviewValue({payload,issuedAt,expiresAt,signature});
   }
   const rows=await readOnlyTransaction(observationSql,names.slice(1).map(k=>a[k]));
   if(!Array.isArray(rows)||rows.length!==1||!exact(rows[0],['observation']))return closed;
   const v=rows[0].observation;
   if(!exact(v,[...names,'receiptDigest','resultDigest','position','state','total'])||
      !names.every(k=>a[k]===v[k])||v.resultDigest!==fixed.steps[a.slot-1].resultDigest||
      v.total!==fixed.steps.length||!Number.isInteger(v.position)||v.position<1||v.position>v.total+1)return closed;
   if(v.receiptDigest===null&&v.position===a.slot&&v.state==='held')return verdict('claim-held');
   if(!receipt||receipt!==v.receiptDigest||v.position<=a.slot)return closed;
   if(v.position===v.total+1?v.state!=='complete':!['ready','held'].includes(v.state))return closed;
   return verdict('historical-receipt-matched');
  }catch{return closed}
 };
}
