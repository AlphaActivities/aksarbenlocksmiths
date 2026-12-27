// Detached review only. No live signing key, provider collector, SQL credentials,
// route, activation or execution authority. Store must commit claims before return.
import {makeFixedRpcReview,digestReviewValue,reviewOperationNames} from './mike-fixed-rpc-mediation.review.mjs';
import {ports,reviewOrigins} from './mike-runtime-identity.review.mjs';
const freeze=Object.freeze;
const exact=(x,k)=>x!==null&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype&&Reflect.ownKeys(x).length===k.length&&k.every(v=>Object.hasOwn(x,v)&&Object.hasOwn(Object.getOwnPropertyDescriptor(x,v),'value'));
const h=(x,n=64)=>typeof x==='string'&&x.length===n&&/^[a-f0-9]+$/.test(x);
const int=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const require=(v)=>{if(!v)throw Error('persistent RPC review rejected')};
const enc=new TextEncoder();
const canonical=x=>JSON.stringify(x,(_k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const bytes=x=>enc.encode(canonical(x));
const unhex=s=>Uint8Array.from(s.match(/../g),x=>parseInt(x,16));
const tohex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const roleIndex={publishBatch:0,lookup:1,reserve:1,resume:1,recordTerminal:2,settle:2,debitOnce:3,attestTerminal:4};
const result=(status)=>freeze({status,reviewOnly:true,hold:true,executionAuthorized:false,activationAuthorized:false});
const planKeys=['scope','grantDigest','releaseDigest','steps'];
const stepKeys=['operation','argsDigest','catalogDigest','resultDigest'];
const challengeKeys=['domain','releaseDigest','binding','configId','login','effective','pid','operation','argsDigest','catalogDigest','nonce'];
const envelopeKeys=['payload','issuedAt','expiresAt','signature'];
export function snapshotReviewPlan(p){
 require(exact(p,planKeys)&&p.scope==='mike:8019'&&h(p.grantDigest)&&h(p.releaseDigest)&&Array.isArray(p.steps)&&int(p.steps.length,1,12));
 require(p.steps.every(s=>exact(s,stepKeys)&&reviewOperationNames.includes(s.operation)&&[s.argsDigest,s.catalogDigest,s.resultDigest].every(v=>h(v))));
 // Duplicate operation + args pair is disallowed even across slots.
 require(new Set(p.steps.map(s=>s.operation+':'+s.argsDigest)).size===p.steps.length);
 return freeze({scope:p.scope,grantDigest:p.grantDigest,releaseDigest:p.releaseDigest,steps:freeze(p.steps.map(s=>freeze({...s})))});
}
export const reviewPlanDigest=p=>digestReviewValue(['mike-persistent-plan-fixture-v1',snapshotReviewPlan(p)]);
export const reviewEvidenceBytes=(kind,payload,issuedAt,expiresAt)=>bytes(['mike-independent-observer-fixture-v1',kind,payload,issuedAt,expiresAt]);
export const reviewSignerBytes=(challenge,issuedAt,expiresAt)=>bytes([challenge,issuedAt,expiresAt]);
async function importKey(key){require(h(key));return crypto.subtle.importKey('raw',unhex(key),'Ed25519',false,['verify'])}
async function verifyEvidence(key,kind,expected,e){
 require(exact(e,envelopeKeys)&&canonical(e.payload)===canonical(expected)&&h(e.signature,128));
 const now=Date.now();
 require(int(e.issuedAt,0,Number.MAX_SAFE_INTEGER)&&int(e.expiresAt,0,Number.MAX_SAFE_INTEGER)&&e.issuedAt<=now&&now<e.expiresAt&&e.expiresAt-e.issuedAt<=5000&&now-e.issuedAt<=5000);
 require(await crypto.subtle.verify('Ed25519',key,unhex(e.signature),reviewEvidenceBytes(kind,e.payload,e.issuedAt,e.expiresAt)));
 require(Date.now()<e.expiresAt);
}
const matches=(a,b)=>canonical(a)===canonical(b);
// A trusted deployment must pin these public keys independently. The review
// fixture passes synthetic keys; this is not a live provider identity attestation.
export async function makePersistentRpcAuthority(config){
 require(exact(config,['mode','plan','origins','manifestDigest','observerKeyHex','receiptKeyHex','signerKeyHex','signProof','store']));
 const {mode,origins,manifestDigest,observerKeyHex,receiptKeyHex,signerKeyHex,signProof,store}=config;
 require(mode==='disposable-fixture-only'&&reviewOrigins(origins).catalogMatches&&h(manifestDigest)&&[observerKeyHex,receiptKeyHex,signerKeyHex].every(v=>h(v))&&new Set([observerKeyHex,receiptKeyHex,signerKeyHex]).size===3&&typeof signProof==='function'&&exact(store,['claim','finish'])&&typeof store.claim==='function'&&typeof store.finish==='function');
 const plan=snapshotReviewPlan(config.plan);
 const bindingIds=freeze(Object.fromEntries(origins.proposed.map(p=>[p.binding,p.configId])));
 const claim=store.claim,finish=store.finish;
 require(await reviewPlanDigest(plan)===manifestDigest);
 const [observer,receiptVerifier,signer]=await Promise.all([observerKeyHex,receiptKeyHex,signerKeyHex].map(importKey));
 const base=freeze({scope:plan.scope,grantDigest:plan.grantDigest,manifestDigest,releaseDigest:plan.releaseDigest});
 function step(slot){require(int(slot,1,plan.steps.length));return plan.steps[slot-1]}
 function checkChallenge(slot,c){
  const s=step(slot),p=ports[roleIndex[s.operation]];
  require(exact(c,challengeKeys)&&c.domain==='mike-fixed-rpc-fixture-v1'&&c.releaseDigest===plan.releaseDigest&&c.operation===s.operation&&c.argsDigest===s.argsDigest&&c.catalogDigest===s.catalogDigest&&c.binding===p.binding&&c.configId===bindingIds[p.binding]&&c.login===p.login&&c.effective===p.effective&&int(c.pid,1,2147483647)&&h(c.nonce));
  return freeze({...c});
 }
 async function issue(slot,challenge,evidence){
  try{
   const c=checkChallenge(slot,challenge);
   const expected=freeze({...base,slot,challenge:c});
   await verifyEvidence(observer,'catalog',expected,evidence);
   const issuedAt=Date.now(),expiresAt=Math.min(issuedAt+3000,evidence.expiresAt);
   require(expiresAt>issuedAt);
   const signature=await signProof(reviewSignerBytes(c,issuedAt,expiresAt));
   require(h(signature,128)&&await crypto.subtle.verify('Ed25519',signer,unhex(signature),reviewSignerBytes(c,issuedAt,expiresAt))&&Date.now()<expiresAt);
   const proof=freeze({challenge:c,issuedAt,expiresAt,signature});
   const record=freeze({...base,slot,operation:c.operation,argsDigest:c.argsDigest,catalogDigest:c.catalogDigest,nonce:c.nonce,challengeDigest:await digestReviewValue(c),proofDigest:await digestReviewValue(proof)});
   // Durable claim MUST commit before a proof leaves the authority. Any ambiguous
   // acknowledgment is withheld. No expiry or release of a held attempt.
   require(await claim(record)===true&&Date.now()<expiresAt);
   return proof;
  }catch{return null}
 }
 async function confirm(slot,proof,fixtureResult,evidence){
  try{
   const s=step(slot),p=proof;
   require(exact(p,['challenge','issuedAt','expiresAt','signature'])&&h(p.signature,128));
   const c=checkChallenge(slot,p.challenge);
   require(int(p.issuedAt,0,Number.MAX_SAFE_INTEGER)&&int(p.expiresAt,p.issuedAt+1,p.issuedAt+3000)&&await crypto.subtle.verify('Ed25519',signer,unhex(p.signature),reviewSignerBytes(c,p.issuedAt,p.expiresAt)));
   require(exact(fixtureResult,['status','result','reviewOnly','executionAuthorized','activationAuthorized','hold'])&&fixtureResult.status==='fixture-result'&&fixtureResult.reviewOnly===true&&fixtureResult.executionAuthorized===false&&fixtureResult.activationAuthorized===false&&fixtureResult.hold===true&&(s.operation==='lookup'||fixtureResult.result===true));
   const resultDigest=await digestReviewValue(fixtureResult.result);
   require(resultDigest===s.resultDigest);
   const record=freeze({...base,slot,nonce:c.nonce,challengeDigest:await digestReviewValue(c),proofDigest:await digestReviewValue(p),resultDigest});
   await verifyEvidence(receiptVerifier,'commit',record,evidence);
   require(evidence.issuedAt>=p.issuedAt);
   return await finish(freeze({...record,receiptDigest:await digestReviewValue(evidence)}))===true;
  }catch{return false}
 }
 return freeze({issue,confirm});
}
// Wraps the existing eight typed RPCs. The observer and receipt collector are
// separately trusted fixtures, not runtime-generated truth in a live system.
export async function makePersistentFixedRpcReview(config){
 require(exact(config,['mode','plan','manifestDigest','rpcConfig','authority','observeCatalog','observeCommit'])&&config.mode==='disposable-fixture-only'&&typeof config.observeCatalog==='function'&&typeof config.observeCommit==='function'&&exact(config.authority,['issue','confirm'])&&typeof config.authority.issue==='function'&&typeof config.authority.confirm==='function');
 const plan=snapshotReviewPlan(config.plan),manifestDigest=config.manifestDigest;
 require(await reviewPlanDigest(plan)===manifestDigest&&config.rpcConfig.releaseDigest===plan.releaseDigest&&config.rpcConfig.mode==='disposable-fixture-only');
 const rpcConfig=freeze({...config.rpcConfig}),issue=config.authority.issue,confirm=config.authority.confirm,observeCatalog=config.observeCatalog,observeCommit=config.observeCommit;
 const base=freeze({scope:plan.scope,grantDigest:plan.grantDigest,manifestDigest,releaseDigest:plan.releaseDigest});
 return freeze({async run(slot,input){
  if(!int(slot,1,plan.steps.length))return result('invalid');
  let proof;
  try{
   const mediator=await makeFixedRpcReview({...rpcConfig,issueProof:async challenge=>{
    require(!proof);
    const observation=await observeCatalog(freeze({...base,slot,challenge}));
    proof=await issue(slot,challenge,observation);
    require(proof!==null);
    return proof;
   }});
   const actual=await mediator[plan.steps[slot-1].operation](input);
   // Never emit a success if database commit was denied or not known.
   if(actual.status!=='fixture-result'||!proof)return result('held');
   const record=freeze({...base,slot,nonce:proof.challenge.nonce,challengeDigest:await digestReviewValue(proof.challenge),proofDigest:await digestReviewValue(proof),resultDigest:await digestReviewValue(actual.result)});
   const evidence=await observeCommit(record);
   if(await confirm(slot,proof,actual,evidence)!==true)return result('held');
   return result('fixture-confirmed');
  }catch{return result('held')}
 }});
}
