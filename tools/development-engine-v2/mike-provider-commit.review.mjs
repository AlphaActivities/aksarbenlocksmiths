// Read-only observer for a disposable synthetic provider. Never executes, retries,
// releases a hold or issues a live receipt. A missing row proves no outcome.
const fields=['scope','grantDigest','manifestDigest','releaseDigest','slot','nonce','challengeDigest','proofDigest'];
const evidenceFields=[...fields,'effectValue','txid','recordedAtMs'];
const exact=(x,keys)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Reflect.ownKeys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k)&&Object.hasOwn(Object.getOwnPropertyDescriptor(x,k),'value'));
const hex=(x,n=64)=>typeof x==='string'&&x.length===n&&/^[0-9a-f]+$/.test(x);
const bytes=x=>Uint8Array.from(x.match(/../g),v=>parseInt(v,16));
const valid=t=>exact(t,fields)&&t.scope==='mike:8019:disposable'&&t.slot===1&&fields.filter(x=>!['scope','slot'].includes(x)).every(k=>hex(t[k]));
const rowValid=(t,r)=>exact(r,evidenceFields)&&fields.every(k=>t[k]===r[k])&&r.effectValue===1&&typeof r.txid==='string'&&/^[0-9]{1,20}$/.test(r.txid)&&Number.isSafeInteger(r.recordedAtMs)&&r.recordedAtMs>0;
const canonical=x=>JSON.stringify(x,(_k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
export const providerEvidenceBytes=(p,at)=>new TextEncoder().encode(canonical(['mike-provider-commit-fixture-audit-v1',p,at]));
export const observerQuery='SELECT session_user::text AS login,current_user::text AS effective,current_database() AS database,current_setting(\'transaction_read_only\') AS readonly,mike_provider_commit_fixture.observe_fixture($1::text,$2::text,$3::text,$4::integer,$5::text,$6::text,$7::text) AS observation';
const verdict=status=>Object.freeze({status,hold:true,reviewOnly:true,retry:false,executionAuthorized:false,activationAuthorized:false});
const unresolved=verdict('unresolved');
export async function makeProviderObserver({mode,readOnlyTransaction,sign,publicKeyHex}){
 if(mode!=='disposable-fixture-only'||typeof readOnlyTransaction!=='function'||typeof sign!=='function'||!hex(publicKeyHex))throw Error('fixture only');
 const key=await crypto.subtle.importKey('raw',bytes(publicKeyHex),'Ed25519',false,['verify']);
 return async ticket=>{
  try{
   if(!valid(ticket))return null;
   const t=Object.freeze({...ticket});
   const rows=await readOnlyTransaction(observerQuery,fields.slice(1).map(k=>t[k]));
   if(!Array.isArray(rows)||rows.length!==1||!exact(rows[0],['login','effective','database','readonly','observation']))return null;
   const {login,effective,database,readonly,observation:r}=rows[0];
   if(login!=='mike_provider_fixture_observer'||effective!==login||database!=='postgres'||readonly!=='on'||!rowValid(t,r))return null;
   const payload=Object.freeze({...r}),observedAt=Date.now();
   if(payload.recordedAtMs>observedAt)return null;
   const signature=await sign(providerEvidenceBytes(payload,observedAt));
   if(!hex(signature,128)||!await crypto.subtle.verify('Ed25519',key,bytes(signature),providerEvidenceBytes(payload,observedAt)))return null;
   return Object.freeze({payload,observedAt,signature});
  }catch{return null}
 };
}
export async function makeProviderAudit({mode,publicKeyHex}){
 if(mode!=='disposable-fixture-only'||!hex(publicKeyHex))throw Error('fixture only');
 const key=await crypto.subtle.importKey('raw',bytes(publicKeyHex),'Ed25519',false,['verify']);
 return async(ticket,envelope)=>{
  try{
   if(!valid(ticket)||!exact(envelope,['payload','observedAt','signature'])||!rowValid(ticket,envelope.payload))return unresolved;
   const p=Object.freeze({...envelope.payload}),at=envelope.observedAt,sig=envelope.signature;
   if(!Number.isSafeInteger(at)||at<p.recordedAtMs||at>Date.now()||!hex(sig,128))return unresolved;
   if(!await crypto.subtle.verify('Ed25519',key,bytes(sig),providerEvidenceBytes(p,at)))return unresolved;
   return verdict('fixture-commit-observed');
  }catch{return unresolved}
 };
}
