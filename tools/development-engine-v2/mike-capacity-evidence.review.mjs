// Dormant verifier only. No production keys, signing, provider access or execution.
// The configured readers and independent expected-terminal lookup are trusted infrastructure.
import {limits} from './mike-capacity.review.mjs';
import {mikeCapacitySourcePinDigest} from './mike-capacity-restricted-ports.review.mjs';
const resources=Object.freeze(Object.keys(limits));
const counters=new Set(['requests','workflowSteps','browserMs']);
const digest=/^[a-f0-9]{64}$/, sha=/^[a-f0-9]{40}$/, request=/^mike-[a-f0-9]{64}$/;
const exact=(o,ks)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
const integer=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const token=v=>typeof v==='string'&&v.length>0&&v.length<=256&&v.trim()===v;
const meterFields=Object.freeze(['kind','version','releaseSha','sourcePinDigest','resource','provider','scopeId','scope','complete','authoritative','sampled','periodStart','used','usedUpperBound','observedAt','coveredThrough','validThrough','sourceEvidenceDigest']);
const terminalFields=Object.freeze(['kind','version','releaseSha','sourcePinDigest','requestId','instanceId','terminalState','terminalAt','coveredAt','issuedAt','receiptDigest','coverageDigest']);
const expectedFields=['instanceId','terminalState','terminalAt','coveredAt','receiptDigest','coverageDigest'];
const hex=bytes=>Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
const bytes=h=>Uint8Array.from(h.match(/../g),x=>parseInt(x,16));
const hash=async b=>hex(await crypto.subtle.digest('SHA-256',b));
const encode=(kind,fields,p)=>new TextEncoder().encode(JSON.stringify(['mike-capacity-evidence-v1',kind,fields.map(k=>p[k])]));
const invalid=()=>{throw Error('independent capacity evidence rejected');};
async function importPinned(p){
 if(!exact(p,['spkiHex','sha256'])||typeof p.spkiHex!=='string'||!/^[a-f0-9]{182}$/.test(p.spkiHex)||typeof p.sha256!=='string'||!digest.test(p.sha256))invalid();
 const raw=bytes(p.spkiHex);if(await hash(raw)!==p.sha256)invalid();
 return crypto.subtle.importKey('spki',raw,{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
}
const copy=(o,ks)=>Object.freeze(Object.fromEntries(ks.map(k=>[k,o[k]])));
async function verified(envelope,kind,fields,key){
 if(!exact(envelope,['payload','signature'])||!exact(envelope.payload,fields)||typeof envelope.signature!=='string'||!/^[a-f0-9]{128}$/.test(envelope.signature))invalid();
 const p=copy(envelope.payload,fields), signature=bytes(envelope.signature);
 // Flat primitive fields only: no nested values, getters are snapshotted before await.
 if(fields.some(k=>p[k]!==null&&!['string','number','boolean'].includes(typeof p[k])))invalid();
 const canonical=encode(kind,fields,p);
 if(!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,signature,canonical))invalid();
 return {p,canonical};
}
export async function makeMikeVerifiedCapacityEvidence({pinnedSources,sourcePinDigest,releaseSha,meterKey,terminalKey,readMeterEvidence,readTerminalEvidence,lookupExpectedTerminal,now=Date.now}={}){
 if(typeof releaseSha!=='string'||!sha.test(releaseSha)||typeof sourcePinDigest!=='string'||!digest.test(sourcePinDigest)||[readMeterEvidence,readTerminalEvidence,lookupExpectedTerminal,now].some(f=>typeof f!=='function')||!exact(pinnedSources,resources)||!exact(meterKey,['spkiHex','sha256'])||!exact(terminalKey,['spkiHex','sha256']))invalid();
 const pins=Object.freeze(Object.fromEntries(resources.map(r=>{
  const p=pinnedSources[r];if(!exact(p,['provider','scopeId'])||!token(p.provider)||!token(p.scopeId))invalid();
  return [r,copy(p,['provider','scopeId'])];
 })));
 const mk=copy(meterKey,['spkiHex','sha256']), tk=copy(terminalKey,['spkiHex','sha256']);
 if(mk.sha256===tk.sha256||await mikeCapacitySourcePinDigest(pins)!==sourcePinDigest)invalid();
 const [meter,terminal]=await Promise.all([importPinned(mk),importPinned(tk)]);
 const common=(p,kind)=>p.kind===kind&&p.version===1&&p.releaseSha===releaseSha&&p.sourcePinDigest===sourcePinDigest;
 const readers=Object.freeze(Object.fromEntries(resources.map(resource=>[resource,async args=>{
  if(!exact(args,['resource','periodStart'])||args.resource!==resource)invalid();
  const periodStart=args.periodStart,t0=now();
  if(!integer(t0)||periodStart!==(counters.has(resource)?Math.floor(t0/86400000)*86400000:null))invalid();
  const {p}=await verified(await readMeterEvidence(Object.freeze({resource,periodStart})),'meter',meterFields,meter);
  const t=now();
  if(!common(p,'meter')||p.resource!==resource||p.periodStart!==periodStart||p.provider!==pins[resource].provider||p.scopeId!==pins[resource].scopeId||p.scope!=='account-wide'||p.complete!==true||p.authoritative!==true||p.sampled!==false||typeof p.sourceEvidenceDigest!=='string'||!digest.test(p.sourceEvidenceDigest)||![t,p.used,p.usedUpperBound,p.observedAt,p.coveredThrough,p.validThrough].every(integer)||t<t0||p.used>p.usedUpperBound||p.usedUpperBound>limits[resource]||p.coveredThrough>p.observedAt||p.observedAt>t||p.validThrough<=t||p.validThrough-p.coveredThrough>60000||t-p.coveredThrough>60000||(periodStart!==null&&(p.coveredThrough<periodStart||Math.floor(t/86400000)*86400000!==periodStart)))invalid();
  return copy(p,meterFields.slice(4,17));
 }]))); 
 async function verifyTerminalEvidence(id){
  if(typeof id!=='string'||!request.test(id))invalid();
  const t0=now();if(!integer(t0))invalid();
  const {p,canonical}=await verified(await readTerminalEvidence(Object.freeze({requestId:id})),'terminal',terminalFields,terminal);
  const expected=await lookupExpectedTerminal(Object.freeze({requestId:id}));
  const t=now();
  if(!common(p,'terminal')||p.requestId!==id||!token(p.instanceId)||!['complete','failed','canceled'].includes(p.terminalState)||![p.terminalAt,p.coveredAt,p.issuedAt,t].every(integer)||t<t0||p.terminalAt>p.coveredAt||p.coveredAt>p.issuedAt||p.issuedAt>t||typeof p.receiptDigest!=='string'||!digest.test(p.receiptDigest)||typeof p.coverageDigest!=='string'||!digest.test(p.coverageDigest)||!exact(expected,expectedFields)||expectedFields.some(k=>expected[k]!==p[k]))invalid();
  return Object.freeze({verified:true,requestId:id,terminalDigest:await hash(canonical),terminalAt:p.terminalAt,coveredAt:p.coveredAt});
 }
 return Object.freeze({readers,verifyTerminalEvidence});
}
