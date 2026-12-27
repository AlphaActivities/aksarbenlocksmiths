// Dormant cryptographic review protocol. No network, runtime RPC, signing,
// deployment, authorization, ledger write or activation API. Keys/readers must
// be pinned by independent reviewed server configuration, not request inputs.
import {reviewBoundedPilot,reviewBrowserClosure,dimensions} from './mike-bounded-pilot.review.mjs';
const H=/^[a-f0-9]{64}$/, SHA=/^[a-f0-9]{40}$/, UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const original='82c04237483c2e89478310e3517e2cfc4ab3d7c7e4bf38b46b5d1c802251c43c';
const instance='alpha-v2-8019-'+original;
const originalSigner='e944d70f9fdf835989c062e1c8df6a97dc15fe15';
const candidate='d39a24009d420f00e1d9bc6b0715f4a326a32069';
const project='zkmpjxqalntloinlaxmh';
const roles=Object.freeze(['scope','risk','enforcement','grant','revocation','launch','terminal']);
const exact=(o,ks)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
const int=n=>Number.isSafeInteger(n)&&n>=0&&n<=8640000000000000;
const check=(v,msg='invalid proof')=>{if(!v)throw Error(msg);};
const hashString=x=>typeof x==='string'&&H.test(x);
const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
const unhex=s=>Uint8Array.from(s.match(/../g),x=>parseInt(x,16));
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
const digest=async bytes=>hex(await crypto.subtle.digest('SHA-256',bytes));
const json=v=>{
 if(v===null||typeof v==='boolean'||typeof v==='string')return JSON.stringify(v);
 if(typeof v==='number'){check(int(v),'invalid number');return JSON.stringify(v);}
 if(Array.isArray(v)){check(v.length<=128&&Array.from(v).every(x=>x!==undefined),'invalid array');return '['+v.map(json).join(',')+']';}
 check(v&&Object.getPrototypeOf(v)===Object.prototype,'invalid object');
 const ks=Object.keys(v).sort();check(ks.length<=64,'oversize object');
 return '{'+ks.map(k=>JSON.stringify(k)+':'+json(v[k])).join(',')+'}';
};
const bytes=raw=>{check(typeof raw==='string'&&raw.length>0&&raw.length<=32768&&raw.length%4===0&&/^[A-Za-z0-9+/]+={0,2}$/.test(raw),'invalid base64');const b=Uint8Array.from(atob(raw),c=>c.charCodeAt(0));check(btoa(String.fromCharCode(...b))===raw,'noncanonical base64');return b;};
const no=reason=>Object.freeze({signedClaimsVerified:false,closureAccepted:false,hold:true,automaticRetry:false,executionAuthorized:false,activationAuthorized:false,migrationAuthorized:false,reason});
const reviewFields=['version','assignmentId','projectRef','candidateSha','originalManifest','originalInstance','runnerReleaseSha','accountScopeDigest','organizationScopeDigest','budget','operations'];
const baseFields=['kind','version','purpose','manifestDigest','signerSourceSha','issuedAt','expiresAt'];
const kinds=Object.freeze(Object.fromEntries(roles.map(r=>[r,'mike-bounded-pilot-'+r+'-v1'])));
const fields={
 scope:['accountScopeDigest','organizationScopeDigest','workersPlan','supabasePlan','scopeEvidenceDigest'],
 risk:['scopeDigest','residualSharedQuotaInterruptionAccepted','additionalSpendCents','productionAllowed','customerDataAllowed'],
 enforcement:['scopeDigest','resourceProofDigests','mode'],
 grant:['scopeDigest','riskDigest','enforcementDigest','grantId','additionalSpendCents','productionAllowed','customerDataAllowed'],
 revocation:['revokedDigests','revokedGrantIds'],
 launch:['grantDigest','slot','operationDigest','debitReceiptDigest','debitAt','sessionId','browserBudgetMs'],
 terminal:['grantDigest','slot','operationDigest','debitReceiptDigest','launchDigest','sessionId','startTime','endTime','closeReason','observedAt','outcome','outcomeEvidenceDigest']
};
const life={scope:300000,risk:86400000,enforcement:86400000,grant:3600000,revocation:60000,launch:300000,terminal:300000};
const snapshot=o=>JSON.parse(json(o));
const stamp=(p,t,role)=>check(int(t)&&int(p.issuedAt)&&int(p.expiresAt)&&p.issuedAt<=t&&p.expiresAt>t&&p.expiresAt-p.issuedAt<=life[role],'stale or invalid '+role);
export async function makeMikeBoundedPilotProofReview(config){
 const {keys,signerSourceSha,runnerReleaseSha,accountScopeDigest,organizationScopeDigest,readSignerRevision,readPublished,readOriginal,readProviderSession,readDebit,now=Date.now}=config??{};
 check(exact(keys,roles)&&typeof signerSourceSha==='string'&&SHA.test(signerSourceSha)&&typeof runnerReleaseSha==='string'&&SHA.test(runnerReleaseSha)&&hashString(accountScopeDigest)&&hashString(organizationScopeDigest)&&[readSignerRevision,readPublished,readOriginal,readProviderSession,readDebit,now].every(f=>typeof f==='function'),'invalid pinned review configuration');
 // Snapshot all key pairs before any await; fingerprints, DER and key distinctness
 // prevent substitution or one key masquerading as several independent roles.
 const pinned=snapshot(keys), seen=new Set(), verifier={};
 for(const r of roles){
  const k=pinned[r];
  check(exact(k,['spkiHex','sha256'])&&typeof k.spkiHex==='string'&&/^[a-f0-9]{88}$/.test(k.spkiHex)&&hashString(k.sha256)&&!seen.has(k.sha256),'invalid or reused role key');
  const raw=unhex(k.spkiHex);check(await digest(raw)===k.sha256,'role key fingerprint mismatch');seen.add(k.sha256);
  verifier[r]=await crypto.subtle.importKey('spki',raw,{name:'Ed25519'},false,['verify']);
 }
 async function envelope(raw,role,md){
  check(exact(raw,['payload','signature']),'invalid envelope');
  // Snapshot untrusted input before awaiting; canonical roundtrip rejects
  // duplicate JSON keys, noncanonical ordering/whitespace and unsafe numbers.
  const pbytes=bytes(raw.payload),sig=bytes(raw.signature);check(sig.length===64,'invalid signature length');
  check(await crypto.subtle.verify('Ed25519',verifier[role],sig,pbytes),'invalid '+role+' signature');
  const rawText=dec.decode(pbytes),p=JSON.parse(rawText);
  check(json(p)===rawText&&exact(p,[...baseFields,...fields[role]])&&p.kind===kinds[role]&&p.version===1&&p.purpose==='review-only'&&p.manifestDigest===md&&p.signerSourceSha===signerSourceSha,'wrong signed scope');
  stamp(p,now(),role);
  return {payload:p,digest:await digest(pbytes),role};
 }
 async function authorize(){
  const revision=await readSignerRevision();
  check(typeof revision==='string'&&SHA.test(revision),'invalid signer revision');
  const publication=snapshot(await readPublished(revision));
  check(exact(publication,['manifest','scope','risk','enforcement','grant','revocation']),'missing protected publication');
  const manifestText=json(publication.manifest);check(enc.encode(manifestText).length<=16384,'manifest too large');const m=JSON.parse(manifestText);
  check(exact(m,reviewFields)&&m.version===1&&m.assignmentId==='8019'&&m.projectRef===project&&m.candidateSha===candidate&&m.originalManifest===original&&m.originalInstance===instance&&m.runnerReleaseSha===runnerReleaseSha&&m.accountScopeDigest===accountScopeDigest&&m.organizationScopeDigest===organizationScopeDigest,'wrong manifest scope');
  const md=await digest(enc.encode(manifestText));
  // Every signed role binds the immutable manifest and pre-reviewed signer source SHA.
  // The separately read publication head is checked before/after; do not create
  // a circular dependency by signing the commit that will contain the signature.
  const [s,r,e,g,v]=await Promise.all(['scope','risk','enforcement','grant','revocation'].map(k=>envelope(publication[k],k,md)));
  check(s.payload.accountScopeDigest===accountScopeDigest&&s.payload.organizationScopeDigest===organizationScopeDigest&&s.payload.workersPlan==='free'&&s.payload.supabasePlan==='free'&&hashString(s.payload.scopeEvidenceDigest),'scope certificate mismatch');
  check(r.payload.scopeDigest===s.digest&&r.payload.residualSharedQuotaInterruptionAccepted===true&&r.payload.additionalSpendCents===0&&r.payload.productionAllowed===false&&r.payload.customerDataAllowed===false,'risk scope mismatch');
  check(e.payload.scopeDigest===s.digest&&e.payload.mode==='review-only'&&exact(e.payload.resourceProofDigests,dimensions)&&Object.values(e.payload.resourceProofDigests).every(hashString)&&new Set(Object.values(e.payload.resourceProofDigests)).size===7,'missing independent dimension claims');
  check(g.payload.scopeDigest===s.digest&&g.payload.riskDigest===r.digest&&g.payload.enforcementDigest===e.digest&&typeof g.payload.grantId==='string'&&UUID.test(g.payload.grantId)&&g.payload.additionalSpendCents===0&&g.payload.productionAllowed===false&&g.payload.customerDataAllowed===false,'grant scope mismatch');
  const all=[s,r,e,g,v], revoked=v.payload;
  check(Array.isArray(revoked.revokedDigests)&&revoked.revokedDigests.every(hashString)&&Array.isArray(revoked.revokedGrantIds)&&revoked.revokedGrantIds.every(x=>typeof x==='string'&&UUID.test(x))&&!revoked.revokedGrantIds.includes(g.payload.grantId)&&![md,...all.map(x=>x.digest)].some(d=>revoked.revokedDigests.includes(d)),'revocation');
  // Signed review claims are not proof of actual provider enforcement or approval.
  const plan=reviewBoundedPilot({assignmentId:m.assignmentId,projectRef:m.projectRef,candidateSha:m.candidateSha,scopeDigest:s.digest,riskDigest:r.digest,enforcementDigest:e.digest,grantDigest:g.digest,budget:m.budget,operations:m.operations});
  check(plan.reviewable,'plan bounds rejected');
  const reg=snapshot(await readOriginal('8019'));
  check(exact(reg,['assignmentId','manifestDigest','instanceId','signerCommit','completionCount'])&&reg.assignmentId==='8019'&&reg.manifestDigest===original&&reg.instanceId===instance&&reg.signerCommit===originalSigner&&reg.completionCount===0,'original registration or completion mismatch');
  check(await readSignerRevision()===revision,'signer changed');
  for(const x of all)stamp(x.payload,now(),x.role);
  return {plan,md,revision,grant:g.digest,grantId:g.payload.grantId,expiresAt:Math.min(...all.map(x=>x.payload.expiresAt)),revokedDigests:revoked.revokedDigests};
 }
 async function reviewAuthorization(){
  try{const a=await authorize();return Object.freeze({signedClaimsVerified:true,manifestDigest:a.md,signerRevision:a.revision,grantDigest:a.grant,validUntil:a.expiresAt,plan:a.plan,providerHardBoundsVerified:false,liveOwnerApprovalVerified:false,hold:true,automaticRetry:false,executionAuthorized:false,activationAuthorized:false,migrationAuthorized:false});}catch(err){return no('proof verification failed; hold retained');}
 }
 async function reviewTerminal(slot,launchRaw,terminalRaw){
  try{
   // Copy these inputs synchronously before async reads; caller cannot mutate
   // the signed bytes while the trusted publication is being independently read.
   const launchEnv=snapshot(launchRaw),terminalEnv=snapshot(terminalRaw);
   const a=await authorize(),op=a.plan.operations[slot-1];
   check(int(slot)&&op&&op.slot===slot&&op.budget[4]>0,'not a browser slot');
   const debit=snapshot(await readDebit(a.grant,slot));
   check(exact(debit,['grantDigest','slot','operationDigest','receiptDigest','debitAt','budgetMs','outcome'])&&debit.grantDigest===a.grant&&debit.slot===slot&&debit.operationDigest===op.operationDigest&&hashString(debit.receiptDigest)&&int(debit.debitAt)&&debit.budgetMs===op.budget[4]&&debit.outcome===null,'persisted debit mismatch');
   const [l,t]=await Promise.all([envelope(launchEnv,'launch',a.md),envelope(terminalEnv,'terminal',a.md)]);
   const x=l.payload,y=t.payload;
   check(![l.digest,t.digest,debit.receiptDigest].some(d=>a.revokedDigests.includes(d)),'revoked terminal evidence');
   for(const p of [x,y])check(p.grantDigest===a.grant&&p.slot===slot&&p.operationDigest===op.operationDigest&&p.debitReceiptDigest===debit.receiptDigest,'terminal binding mismatch');
   check(x.debitAt===debit.debitAt&&x.browserBudgetMs===debit.budgetMs&&typeof x.sessionId==='string'&&UUID.test(x.sessionId)&&y.sessionId===x.sessionId&&y.launchDigest===l.digest&&y.outcome==='success'&&hashString(y.outcomeEvidenceDigest)&&x.issuedAt>=debit.debitAt&&y.issuedAt>=x.issuedAt&&int(y.observedAt)&&y.observedAt<=y.issuedAt,'launch or terminal receipt mismatch');
   // Independent authenticated readback, not caller-provided session fields.
   const live=snapshot(await readProviderSession(x.sessionId));
   check(exact(live,['sessionId','startTime','endTime','closeReason'])&&['sessionId','startTime','endTime','closeReason'].every(k=>live[k]===y[k]),'provider terminal mismatch');
   const closure=reviewBrowserClosure({expected:{sessionId:x.sessionId,debitAt:debit.debitAt,budgetMs:debit.budgetMs},session:live,observedAt:y.observedAt});
   check(closure.closureAccepted&&x.issuedAt>=live.startTime&&x.issuedAt<=live.endTime,'provider closure rejected');
   // Re-read authorization/revocations and debit to eliminate stale evidence
   // or changed publication. Any race/mismatch holds, never retries.
   const b=await authorize();
   check(a.md===b.md&&a.grant===b.grant&&a.revision===b.revision&&![l.digest,t.digest,debit.receiptDigest].some(d=>b.revokedDigests.includes(d))&&json(await readDebit(a.grant,slot))===json(debit),'terminal state changed');
   stamp(x,now(),'launch');stamp(y,now(),'terminal');
   return Object.freeze({signedClaimsVerified:true,closureAccepted:true,terminalDigest:t.digest,launchDigest:l.digest,providerHardBoundsVerified:false,liveOwnerApprovalVerified:false,hold:true,automaticRetry:false,executionAuthorized:false,activationAuthorized:false,migrationAuthorized:false});
  }catch(err){return no('proof verification failed; hold retained');}
 }
 return Object.freeze({reviewAuthorization,reviewTerminal});
}
