// Review-only signing of independently queried actual ledger effects in disposable
// PG17. A debit/reservation is not a provider terminal outcome or permission to
// launch, retry, settle, release, or advance. No runtime imports or live keys.
const hex=(x,n=64)=>typeof x==='string'&&x.length===n&&/^[a-f0-9]+$/.test(x);
const exact=(x,keys)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Reflect.ownKeys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k)&&Object.hasOwn(Object.getOwnPropertyDescriptor(x,k),'value'));
const caps=[5000000,5000000,100,30,120000,10000000,1000000];
const resources=['databaseBytes','storageBytes','requests','workflowSteps','browserMs'];
const strictCaps=[400000000,800000000,80000,2400,480000];
const isBudget=x=>Array.isArray(x)&&Object.getPrototypeOf(x)===Array.prototype&&x.length===7&&Reflect.ownKeys(x).length===8&&caps.every((cap,i)=>Object.hasOwn(Object.getOwnPropertyDescriptor(x,String(i))??{},'value')&&Number.isSafeInteger(x[i])&&x[i]>=0&&x[i]<=cap)&&x.some(v=>v>0);
const isEstimate=x=>exact(x,resources)&&resources.every((k,i)=>Number.isSafeInteger(x[k])&&x[k]>0&&x[k]<=strictCaps[i]);
// Release/proof digests are caller correlation tags ONLY; SQL cannot verify
// their provenance. Signature covers correlation but does not certify it.
const base=['kind','scope','releaseDigest','proofDigest'];
const debitFields=['grantDigest','manifestDigest','slot','operationDigest','budget'];
const reserveFields=['requestId','estimate','batchId','pin'];
const valid=t=>{
 if(!t||!['debit','reservation'].includes(t.kind)||!exact(t,[...base,...(t.kind==='debit'?debitFields:reserveFields)])||t.scope!=='mike:8019:disposable'||!hex(t.releaseDigest)||!hex(t.proofDigest))return false;
 return t.kind==='debit'?hex(t.grantDigest)&&hex(t.manifestDigest)&&Number.isInteger(t.slot)&&t.slot>=1&&t.slot<=12&&hex(t.operationDigest)&&isBudget(t.budget): typeof t.requestId==='string'&&/^mike-[a-f0-9]{64}$/.test(t.requestId)&&isEstimate(t.estimate)&&hex(t.batchId)&&hex(t.pin);
};
const canonical=x=>JSON.stringify(x,(_k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const matches=(t,r)=>{
 if(t.kind==='debit')return exact(r,[...debitFields,'requestId','outcome','terminalDigest'])&&debitFields.filter(k=>k!=='budget').every(k=>t[k]===r[k])&&isBudget(r.budget)&&canonical(r.budget)===canonical(t.budget)&&r.requestId==='mike-pilot-'+t.grantDigest+'-'+t.slot&&r.outcome===null&&r.terminalDigest===null;
 return exact(r,[...reserveFields,'state','terminalDigest'])&&reserveFields.filter(k=>k!=='estimate').every(k=>t[k]===r[k])&&isEstimate(r.estimate)&&canonical(t.estimate)===canonical(r.estimate)&&r.state==='held'&&r.terminalDigest===null;
};
const unhex=x=>Uint8Array.from(x.match(/../g),v=>parseInt(v,16));
const bytes=(t,row,at)=>new TextEncoder().encode(canonical(['mike-actual-restricted-ledger-fixture-v1',t,row,at]));
const prefix="SELECT session_user::text AS login,current_user::text AS effective,current_database() AS database,current_setting('transaction_read_only') AS readonly,";
export const queries=Object.freeze({
 debit:prefix+'engine_v2_mike_pilot_review.observe_fixture_debit($1::text,$2::text,$3::int,$4::text,$5::text::bigint[]) AS evidence',
 reservation:prefix+'engine_v2_mike_capacity.observe_fixture_reservation($1::text,$2::text::jsonb,$3::text,$4::text) AS evidence'
});
const args=t=>t.kind==='debit'?[t.grantDigest,t.manifestDigest,t.slot,t.operationDigest,'{'+t.budget.join(',')+'}']:[t.requestId,canonical(t.estimate),t.batchId,t.pin];
const verdict=status=>Object.freeze({status,reviewOnly:true,hold:true,retry:false,releaseAuthorized:false,executionAuthorized:false,activationAuthorized:false,terminalProof:false,advanceAuthorized:false});
const unresolved=verdict('unresolved');
export async function makeActualLedgerAudit({mode,publicKeyHex}){
 if(mode!=='disposable-fixture-only'||!hex(publicKeyHex))throw Error('disposable fixture only');
 const key=await crypto.subtle.importKey('raw',unhex(publicKeyHex),'Ed25519',false,['verify']);
 return async(t,e)=>{
  try{
   if(!valid(t)||!exact(e,['ticket','row','observedAt','signature'])||!valid(e.ticket)||canonical(t)!==canonical(e.ticket)||!matches(t,e.row)||!Number.isSafeInteger(e.observedAt)||e.observedAt<=0||e.observedAt>Date.now()||!hex(e.signature,128))return unresolved;
   if(!await crypto.subtle.verify('Ed25519',key,unhex(e.signature),bytes(e.ticket,e.row,e.observedAt)))return unresolved;
   return verdict(t.kind==='debit'?'persistent-debit-observed':'persistent-reservation-observed');
  }catch{return unresolved}
 };
}
export async function makeActualLedgerObserver({mode,publicKeyHex,readOnlyTransaction,sign}){
 if(typeof readOnlyTransaction!=='function'||typeof sign!=='function')throw Error('independent read and signer required');
 const audit=await makeActualLedgerAudit({mode,publicKeyHex});
 return async ticket=>{
  try{
   if(!valid(ticket))return null;
   const t=JSON.parse(canonical(ticket));
   const result=await readOnlyTransaction(queries[t.kind],args(t));
   if(!Array.isArray(result)||result.length!==1||!exact(result[0],['login','effective','database','readonly','evidence']))return null;
   const {login,effective,database,readonly,evidence}=result[0];
   if(login!=='mike_real_ledger_observer_fixture'||effective!==login||database!=='postgres'||readonly!=='on'||!matches(t,evidence))return null;
   const row=JSON.parse(canonical(evidence)),observedAt=Date.now(),signature=await sign(bytes(t,row,observedAt));
   const envelope={ticket:t,row,observedAt,signature};
   if((await audit(t,envelope)).status==='unresolved')return null;
   return envelope;
  }catch{return null}
 };
}
