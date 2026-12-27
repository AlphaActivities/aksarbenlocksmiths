// Detached disposable-fixture review only. No live binding, credentials, route,
// signer, execution or activation. This is NOT a provider hard resource limit.
import {ports,reviewIdentityReadback,reviewOrigins,IDENTITY_SQL} from './mike-runtime-identity.review.mjs';
import {limits} from './mike-capacity.review.mjs';
const freeze=Object.freeze;
const own=(o,keys)=>o!==null&&typeof o==='object'&&Object.getPrototypeOf(o)===Object.prototype&&Reflect.ownKeys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k)&&Object.hasOwn(Object.getOwnPropertyDescriptor(o,k),'value'));
const hex=(x,n=64)=>typeof x==='string'&&x.length===n&&/^[0-9a-f]+$/.test(x);
const req=x=>typeof x==='string'&&/^mike-[0-9a-f]{64}$/.test(x);
const epoch=x=>Number.isSafeInteger(x)&&x>=0&&x<=8640000000000000;
const iso=x=>new Date(x).toISOString();
const integer=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const dims=Object.keys(limits);
const amounts=(o,positive)=>own(o,dims)&&dims.every(k=>integer(o[k],positive?1:0,limits[k]));
const ordered=o=>Object.fromEntries(dims.map(k=>[k,o[k]]));
const assert=(v)=>{if(!v)throw Error('fixed RPC review rejected')};
const enc=new TextEncoder();
const toHex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const fromHex=s=>Uint8Array.from(s.match(/../g),x=>parseInt(x,16));
const canonical=x=>JSON.stringify(x,(_k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
export const digestReviewValue=async x=>toHex(await crypto.subtle.digest('SHA-256',enc.encode(canonical(x))));
const op=(port,signature,validate,params,read=false)=>freeze({port,signature,validate,params,read});
const requestEstimate=o=>own(o,['requestId','estimate'])&&req(o.requestId)&&amounts(o.estimate,true);
const estimateParams=o=>[o.requestId,JSON.stringify(ordered(o.estimate))];
const defs=freeze({
 publishBatch:op(0,'publish_batch($4::text,$5::text,$6::timestamptz,$7::timestamptz,$8::timestamptz,$9::jsonb)',
  o=>own(o,['batchId','pin','observedAt','validThrough','periodStart','usage'])&&hex(o.batchId)&&hex(o.pin)&&[o.observedAt,o.validThrough,o.periodStart].every(epoch)&&o.periodStart%86400000===0&&o.periodStart<=o.observedAt&&o.observedAt<o.validThrough&&o.validThrough-o.observedAt<=60000&&amounts(o.usage,false),
  o=>[o.batchId,o.pin,iso(o.observedAt),iso(o.validThrough),iso(o.periodStart),JSON.stringify(ordered(o.usage))]),
 lookup:op(1,'lookup($4::text)',o=>own(o,['requestId'])&&req(o.requestId),o=>[o.requestId],true),
 reserve:op(1,'reserve($4::text,$5::jsonb)',requestEstimate,estimateParams),
 resume:op(1,'resume($4::text,$5::jsonb)',requestEstimate,estimateParams),
 recordTerminal:op(2,'record_terminal($4::text,$5::text,$6::timestamptz,$7::timestamptz)',
  o=>own(o,['requestId','terminalDigest','terminalAt','coveredAt'])&&req(o.requestId)&&hex(o.terminalDigest)&&epoch(o.terminalAt)&&epoch(o.coveredAt)&&o.terminalAt<=o.coveredAt,
  o=>[o.requestId,o.terminalDigest,iso(o.terminalAt),iso(o.coveredAt)]),
 settle:op(2,'settle($4::text,$5::text)',o=>own(o,['requestId','terminalDigest'])&&req(o.requestId)&&hex(o.terminalDigest),o=>[o.requestId,o.terminalDigest]),
 debitOnce:op(3,'debit_once($4::text,$5::text,$6::integer,$7::text)',
  o=>own(o,['grantDigest','manifestDigest','slot','operationDigest'])&&hex(o.grantDigest)&&hex(o.manifestDigest)&&integer(o.slot,1,12)&&hex(o.operationDigest),
  o=>[o.grantDigest,o.manifestDigest,o.slot,o.operationDigest]),
 attestTerminal:op(4,'attest_terminal($4::text,$5::integer,$6::text,$7::text,$8::text,$9::timestamptz,$10::text,$11::text,$12::bigint)',
  o=>own(o,['grantDigest','slot','operationDigest','outcome','proofDigest','finishedAt','sessionHash','closureHash','durationMs'])&&hex(o.grantDigest)&&integer(o.slot,1,12)&&hex(o.operationDigest)&&['success','failure'].includes(o.outcome)&&hex(o.proofDigest)&&epoch(o.finishedAt)&&((o.sessionHash===null&&o.closureHash===null&&o.durationMs===null)||(o.outcome==='success'&&hex(o.sessionHash)&&hex(o.closureHash)&&integer(o.durationMs,0,120000))),
  o=>[o.grantDigest,o.slot,o.operationDigest,o.outcome,o.proofDigest,iso(o.finishedAt),o.sessionHash,o.closureHash,o.durationMs])
});
export const reviewOperationNames=freeze(Object.keys(defs));
const catalogSql='SELECT pg_catalog.pg_backend_pid()::int AS pid, q.jsonb_build_object AS catalog FROM ('+IDENTITY_SQL+') AS q';
const queries=freeze(Object.fromEntries(Object.entries(defs).map(([name,d])=>[name,
 'SELECT session_user::text AS login,current_user::text AS effective,pg_catalog.pg_backend_pid()::int AS pid,CASE WHEN session_user::text=$1::text AND current_user::text=$2::text AND pg_catalog.pg_backend_pid()=$3::integer THEN '+ports[d.port].schema+'.'+d.signature+' ELSE NULL END AS result'
])));
const setup=freeze(["SET LOCAL statement_timeout='1500ms'","SET LOCAL lock_timeout='250ms'","SET LOCAL idle_in_transaction_session_timeout='3000ms'","SET LOCAL search_path=pg_catalog,public"]);
const safeResult=(status,result=null)=>freeze({status,result,reviewOnly:true,executionAuthorized:false,activationAuthorized:false,hold:true});
const row=(rows,fields)=>{assert(Array.isArray(rows)&&rows.length===1&&own(rows[0],fields));return rows[0]};
const verifyResult=(d,v,params)=>{
 if(!d.read){assert(typeof v==='boolean');return v}
 assert(v&&v.requestId===params[0]&&['absent','held','terminal','settled'].includes(v.state));
 if(v.state==='absent'){assert(own(v,['requestId','state']));return freeze({requestId:v.requestId,state:v.state})}
 assert(own(v,['requestId','state','estimate'])&&amounts(v.estimate,true));
 return freeze({requestId:v.requestId,state:v.state,estimate:freeze(ordered(v.estimate))});
};
// The transport and proof issuer are trusted fixture dependencies. Neither
// their claims nor this module prove provider identity/origin in production.
export async function makeFixedRpcReview(config){
 assert(own(config,['mode','origins','transports','releaseDigest','publicKeyHex','keyFingerprint','issueProof']));
 const {mode,origins,transports,releaseDigest,publicKeyHex,keyFingerprint,issueProof}=config;
 assert(mode==='disposable-fixture-only'&&reviewOrigins(origins).catalogMatches&&hex(releaseDigest)&&hex(publicKeyHex)&&hex(keyFingerprint)&&typeof issueProof==='function');
 assert(own(transports,ports.map(p=>p.binding))&&ports.every(p=>typeof transports[p.binding]==='function')&&new Set(Object.values(transports)).size===ports.length);
 const bindings=freeze(Object.fromEntries(ports.map(p=>[p.binding,freeze({transaction:transports[p.binding],configId:origins.proposed.find(x=>x.binding===p.binding).configId})])));
 assert(await digestReviewValue(['mike-fixture-ed25519-v1',publicKeyHex])===keyFingerprint);
 const pub=await crypto.subtle.importKey('raw',fromHex(publicKeyHex),{name:'Ed25519'},false,['verify']);
 let busy=false,poisoned=false,count=0;
 const spent=new Set();
 async function invoke(name,input){
  if(poisoned||busy||count>=12)return safeResult('held');
  // All request data is copied to fixed primitive parameters before awaiting.
  let d,params;
  try{assert(Object.hasOwn(defs,name));d=defs[name];assert(d.validate(input));params=d.params(input)}catch{return safeResult('invalid')}
  busy=true;count++;
  try{
   const p=ports[d.port],binding=bindings[p.binding];
   const argsDigest=await digestReviewValue([name,params]);
   if(!d.read){assert(!spent.has(argsDigest));spent.add(argsDigest)}
   const nonce=toHex(crypto.getRandomValues(new Uint8Array(32)));
   let called=false, completed;
   const result=await binding.transaction(async query=>{
    assert(!called&&typeof query==='function');called=true;
    for(const sql of setup)await query(sql,[]);
    await query('SET LOCAL ROLE '+p.effective,[]);
    const before=row(await query(catalogSql,[]),['pid','catalog']);
    assert(integer(before.pid,1,2147483647)&&reviewIdentityReadback({...before.catalog,binding:p.binding}).catalogMatches);
    const catalogDigest=await digestReviewValue(before.catalog);
    const challenge=freeze({domain:'mike-fixed-rpc-fixture-v1',releaseDigest,binding:p.binding,configId:binding.configId,login:p.login,effective:p.effective,pid:before.pid,operation:name,argsDigest,catalogDigest,nonce});
    const started=Date.now(),proof=await issueProof(challenge);
    assert(own(proof,['challenge','issuedAt','expiresAt','signature'])&&canonical(proof.challenge)===canonical(challenge)&&hex(proof.signature,128));
    const now=Date.now();
    assert(epoch(proof.issuedAt)&&epoch(proof.expiresAt)&&started<=proof.issuedAt&&proof.issuedAt<=now&&now<proof.expiresAt&&proof.expiresAt-proof.issuedAt<=5000&&now-started<=5000);
    assert(await crypto.subtle.verify('Ed25519',pub,fromHex(proof.signature),enc.encode(canonical([proof.challenge,proof.issuedAt,proof.expiresAt]))));
    // Same transaction and backend. Recheck catalog after issuer wait.
    const after=row(await query(catalogSql,[]),['pid','catalog']);
    assert(after.pid===before.pid&&await digestReviewValue(after.catalog)===catalogDigest&&Date.now()<proof.expiresAt);
    const rpc=row(await query(queries[name],[p.login,p.effective,before.pid,...params]),['login','effective','pid','result']);
    assert(rpc.login===p.login&&rpc.effective===p.effective&&rpc.pid===before.pid);
    const value=verifyResult(d,rpc.result,params);
    completed=Object.freeze({value});return completed;
   });
   // No success if the transaction callback was skipped or commit uncertain.
   assert(called&&completed&&result===completed);
   if(result.value===false){poisoned=true;return safeResult('denied',false)}
   return safeResult('fixture-result',result.value);
  }catch{poisoned=true;return safeResult('uncertain')}finally{busy=false}
 }
 return freeze(Object.fromEntries(reviewOperationNames.map(n=>[n,input=>invoke(n,input)])));
}
