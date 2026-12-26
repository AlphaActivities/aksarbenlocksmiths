// Review-only bridge to the disposable restricted PostgreSQL fixture.
// No credentials, HTTP route, real providers, migration or execution permission.
import {limits} from './mike-capacity.review.mjs';
import {collectMikeCapacityBatch} from './mike-capacity-batch.review.mjs';

const keys=Object.freeze(Object.keys(limits));
const digest=/^[a-f0-9]{64}$/;
const request=/^mike-[a-f0-9]{64}$/;
const exact=(v,fields)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===fields.length&&fields.every(k=>Object.hasOwn(v,k));
const millis=n=>Number.isSafeInteger(n)&&n>=0&&n<=8640000000000000;
const amount=(v,positive)=>exact(v,keys)&&keys.every(k=>Number.isSafeInteger(v[k])&&v[k]>=(positive?1:0)&&v[k]<=limits[k]);
const stableAmounts=v=>Object.freeze(Object.fromEntries(keys.map(k=>[k,v[k]])));
const iso=n=>new Date(n).toISOString();
const pinSnapshot=pins=>{
 if(!exact(pins,keys))throw Error('invalid source pins');
 return Object.freeze(Object.fromEntries(keys.map(k=>{
  const p=pins[k];
  if(!exact(p,['provider','scopeId'])||[p.provider,p.scopeId].some(v=>typeof v!=='string'||!v.trim()||v!==v.trim()||v.length>256))throw Error('invalid source pins');
  return [k,Object.freeze({provider:p.provider,scopeId:p.scopeId})];
 })));
};
async function hash(value){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value)));
 return Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
}
export async function mikeCapacitySourcePinDigest(pins){
 const p=pinSnapshot(pins);
 return hash(['mike-capacity-source-pins-v1',keys.map(k=>[k,p[k].provider,p[k].scopeId])]);
}
const roleNames=Object.freeze({telemetry:'mike_capacity_telemetry_review',reservation:'mike_capacity_reservation_review',accounting:'mike_capacity_accounting_review'});
const checkSql=sql=>{if(typeof sql!=='function')throw Error('restricted database connection required');};
const checkRequest=id=>{if(typeof id!=='string'||!request.test(id))throw Error('invalid reservation identity');};
const single=(rows,role,field)=>{
 if(!Array.isArray(rows)||rows.length!==1||!exact(rows[0],['effective_role',field])||rows[0].effective_role!==role)throw Error('unverified restricted database role/result');
 return rows[0][field];
};
const bool=(rows,role)=>{
 const v=single(rows,role,'allowed');
 if(typeof v!=='boolean')throw Error('invalid capacity mutation result');
 return v;
};
const safe=async fn=>{try{return await fn();}catch{throw Error('restricted capacity operation failed; reconcile before retry');}};
const no=reason=>Object.freeze({published:false,executionAuthorized:false,migrationAuthorized:false,reason});

// Factory takes reviewed server-side dependencies, not caller request JSON.
// The fixed role predicate is evaluated in the same SQL statement as the RPC.
export function makeMikeRestrictedTelemetryPublisher({sql,readers,pinnedSources,expectedPinDigest,now=Date.now}={}){
 checkSql(sql);
 if(!exact(readers,keys)||keys.some(k=>typeof readers[k]!=='function')||typeof now!=='function'||typeof expectedPinDigest!=='string'||!digest.test(expectedPinDigest))throw Error('invalid telemetry configuration');
 const pins=pinSnapshot(pinnedSources);
 const adapters=Object.freeze(Object.fromEntries(keys.map(k=>[k,readers[k]])));
 return async function publish(){
  try{
   const pin=await mikeCapacitySourcePinDigest(pins);
   if(pin!==expectedPinDigest)return no('source pin mismatch');
   const batch=await collectMikeCapacityBatch({readers:adapters,pinnedSources:pins,now});
   if(batch.readyForLedgerReview!==true)return no(batch.reason);
   const t=now();
   if(![t,batch.periodStart,batch.observedAt,batch.validThrough].every(millis)||batch.observedAt<batch.periodStart||batch.observedAt>t||batch.validThrough<=t||t-batch.observedAt>60000||Math.floor(t/86400000)*86400000!==batch.periodStart)return no('batch expired or outside UTC window');
   if(!Array.isArray(batch.rows)||batch.rows.length!==keys.length||new Set(batch.rows.map(r=>r.resource)).size!==keys.length)return no('invalid batch rows');
   const usage=Object.fromEntries(batch.rows.map(r=>[r.resource,r.used]));
   if(!amount(usage,false)||batch.rows.some(r=>r.observedAt!==batch.observedAt))return no('invalid batch rows');
   const ordered=stableAmounts(usage);
   const id=await hash(['mike-capacity-batch-v1',pin,batch.periodStart,batch.observedAt,batch.validThrough,keys.map(k=>ordered[k])]);
   const t2=now();
   if(!millis(t2)||t2<t||t2>=batch.validThrough)return no('batch expired before publication');
   const rows=await sql`select current_user::text as effective_role, case when current_user='mike_capacity_telemetry_review' then engine_v2_mike_capacity.publish_batch(${id}::text,${pin}::text,${iso(batch.observedAt)}::timestamptz,${iso(batch.validThrough)}::timestamptz,${iso(batch.periodStart)}::timestamptz,${JSON.stringify(ordered)}::jsonb) else null end as allowed`;
   return bool(rows,roleNames.telemetry)?Object.freeze({published:true,batchId:id,executionAuthorized:false,migrationAuthorized:false}):no('ledger rejected batch');
  }catch{return no('telemetry unavailable or ledger result uncertain; do not automatically retry');}
 };
}

export function makeMikeRestrictedReservationPorts(sql){
 checkSql(sql);
 const verifyEstimate=(id,estimate)=>{checkRequest(id);if(!amount(estimate,true))throw Error('invalid reservation estimate');return JSON.stringify(stableAmounts(estimate));};
 return Object.freeze({
  async reserve(id,estimate){
   const payload=verifyEstimate(id,estimate);
   return safe(async()=>bool(await sql`select current_user::text as effective_role, case when current_user='mike_capacity_reservation_review' then engine_v2_mike_capacity.reserve(${id}::text,${payload}::jsonb) else null end as allowed`,roleNames.reservation));
  },
  async resume(id,estimate){
   const payload=verifyEstimate(id,estimate);
   return safe(async()=>bool(await sql`select current_user::text as effective_role, case when current_user='mike_capacity_reservation_review' then engine_v2_mike_capacity.resume(${id}::text,${payload}::jsonb) else null end as allowed`,roleNames.reservation));
  },
  async lookup(id){
   checkRequest(id);
   return safe(async()=>{
    const row=single(await sql`select current_user::text as effective_role, case when current_user='mike_capacity_reservation_review' then engine_v2_mike_capacity.lookup(${id}::text) else null end as result`,roleNames.reservation,'result');
    if(row?.requestId!==id||!['absent','held','terminal','settled'].includes(row.state))throw Error('invalid lookup');
    if(row.state==='absent'){
     if(!exact(row,['requestId','state']))throw Error('malformed absent');
     return Object.freeze({requestId:id,state:'absent',authoritative:true});
    }
    if(!exact(row,['requestId','state','estimate'])||!amount(row.estimate,true))throw Error('malformed estimate');
    return Object.freeze({requestId:id,state:row.state,estimate:stableAmounts(row.estimate),authoritative:true});
   });
  }
 });
}

// Terminal verifier must independently establish provenance, exact request ID,
// terminal digest and actual provider coverage; calling this port is not such proof.
export function makeMikeRestrictedAccountingPorts({sql,verifyTerminalEvidence,now=Date.now}={}){
 checkSql(sql);if(typeof verifyTerminalEvidence!=='function'||typeof now!=='function')throw Error('trusted terminal verifier required');
 async function proof(id){
  checkRequest(id);
  const p=await safe(()=>verifyTerminalEvidence(id));
  const t=now();
  if(!exact(p,['verified','requestId','terminalDigest','terminalAt','coveredAt'])||p.verified!==true||p.requestId!==id||typeof p.terminalDigest!=='string'||!digest.test(p.terminalDigest)||![p.terminalAt,p.coveredAt,t].every(millis)||p.terminalAt>p.coveredAt||p.coveredAt>t)throw Error('invalid independent terminal proof');
  return Object.freeze({...p});
 }
 return Object.freeze({
  async recordTerminal(id){
   const p=await proof(id);
   return safe(async()=>bool(await sql`select current_user::text as effective_role, case when current_user='mike_capacity_accounting_review' then engine_v2_mike_capacity.record_terminal(${id}::text,${p.terminalDigest}::text,${iso(p.terminalAt)}::timestamptz,${iso(p.coveredAt)}::timestamptz) else null end as allowed`,roleNames.accounting));
  },
  async settle(id){
   const p=await proof(id);
   return safe(async()=>bool(await sql`select current_user::text as effective_role, case when current_user='mike_capacity_accounting_review' then engine_v2_mike_capacity.settle(${id}::text,${p.terminalDigest}::text) else null end as allowed`,roleNames.accounting));
  }
 });
}
