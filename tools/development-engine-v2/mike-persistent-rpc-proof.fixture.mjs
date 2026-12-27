import {ports} from './mike-runtime-identity.review.mjs';
import {digestReviewValue} from './mike-fixed-rpc-mediation.review.mjs';
import {origins,catalog,hex,requestId,inputs} from './mike-fixed-rpc-mediation.fixture.mjs';
import {makePersistentRpcAuthority,makePersistentFixedRpcReview,reviewPlanDigest,reviewEvidenceBytes} from './mike-persistent-rpc-proof.review.mjs';
const tohex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const key=()=>crypto.subtle.generateKey('Ed25519',true,['sign','verify']);
const pub=async k=>tohex(await crypto.subtle.exportKey('raw',k.publicKey));
const sign=async (k,b)=>tohex(await crypto.subtle.sign('Ed25519',k.privateKey,b));
export async function reviewFixturePlan(readback=catalog(ports[1])){
 const cat=await digestReviewValue(readback);
 return {scope:'mike:8019',grantDigest:hex(9),releaseDigest:hex(8),steps:[
  {operation:'lookup',argsDigest:await digestReviewValue(['lookup',[requestId]]),catalogDigest:cat,resultDigest:await digestReviewValue({requestId,state:'absent'})},
  {operation:'reserve',argsDigest:await digestReviewValue(['reserve',[requestId,JSON.stringify(inputs.reserve.estimate)]]),catalogDigest:cat,resultDigest:await digestReviewValue(true)}
 ]};
}
export async function fixtureAuthority(plan,store,transports){
 const [observer,receipt,signer]=await Promise.all([key(),key(),key()]);
 const [observerKeyHex,receiptKeyHex,signerKeyHex]=await Promise.all([observer,receipt,signer].map(pub));
 const manifestDigest=await reviewPlanDigest(plan);
 const cfg={mode:'disposable-fixture-only',plan,origins,manifestDigest,observerKeyHex,receiptKeyHex,signerKeyHex,signProof:b=>sign(signer,b),store};
 const authority=await makePersistentRpcAuthority(cfg);
 const evidence=async(k,kind,payload,patch={})=>{
  const issuedAt=Date.now(),expiresAt=issuedAt+4000;
  const e={payload,issuedAt,expiresAt,...patch};
  return {...e,signature:await sign(k,reviewEvidenceBytes(kind,e.payload,e.issuedAt,e.expiresAt))};
 };
 const base={scope:plan.scope,grantDigest:plan.grantDigest,manifestDigest,releaseDigest:plan.releaseDigest};
 const observeCatalog=p=>evidence(observer,'catalog',p);
 const observeCommit=p=>evidence(receipt,'commit',p);
 const rpcConfig={mode:'disposable-fixture-only',origins,transports,releaseDigest:plan.releaseDigest,publicKeyHex:signerKeyHex,keyFingerprint:await digestReviewValue(['mike-fixture-ed25519-v1',signerKeyHex]),issueProof:()=>null};
 const wrapper=async patch=>makePersistentFixedRpcReview({mode:'disposable-fixture-only',plan,manifestDigest,rpcConfig,authority,observeCatalog,observeCommit,...patch});
 const challenge=(slot,nonce=hex(6))=>{const s=plan.steps[slot-1],p=ports[1];return {domain:'mike-fixed-rpc-fixture-v1',releaseDigest:plan.releaseDigest,binding:p.binding,configId:origins.proposed[1].configId,login:p.login,effective:p.effective,pid:721,operation:s.operation,argsDigest:s.argsDigest,catalogDigest:s.catalogDigest,nonce}};
 return {cfg,authority,base,manifestDigest,wrapper,challenge,observeCatalog,observeCommit,evidenceObserver:(kind,payload,patch)=>evidence(observer,kind,payload,patch),evidenceReceipt:(kind,payload,patch)=>evidence(receipt,kind,payload,patch)};
}
// In-memory fixture only; explicitly NOT durable in production.
export function memoryStore(plan){
 let next=1,state='ready',current=null;
 const attempts=[],store={
  async claim(r){
   if(state!=='ready'||r.slot!==next||r.scope!==plan.scope||r.grantDigest!==plan.grantDigest||attempts.some(a=>a.nonce===r.nonce))return false;
   current={...r};attempts.push(current);state='held';return true;
  },
  async finish(r){
   if(state!=='held'||!current||r.scope!==plan.scope||r.grantDigest!==plan.grantDigest||r.slot!==next||r.nonce!==current.nonce||r.proofDigest!==current.proofDigest||r.challengeDigest!==current.challengeDigest||r.resultDigest!==plan.steps[next-1].resultDigest)return false;
   current.receiptDigest=r.receiptDigest;next++;state=next>plan.steps.length?'complete':'ready';return true;
  }
 };
 return {store,read:()=>({state,next,attempts:attempts.map(x=>({...x}))})};
}
export function syntheticTransports(options={}){
 let rpcCount=0;
 const transports=Object.fromEntries(ports.map(p=>[p.binding,async fn=>{
  const out=await fn(async(sql,args)=>{
   if(sql.startsWith('SET LOCAL'))return [];
   if(sql.includes('FROM (WITH ids AS'))return [{pid:721,catalog:catalog(p)}];
   rpcCount++;
   return [{login:p.login,effective:p.effective,pid:721,result:sql.includes('.lookup(')?{requestId,state:'absent'}:options.denied?false:true}];
  });
  if(options.commitLost)throw Error('fixture commit uncertain');
  return out;
 }]));
 return {transports,rpcCount:()=>rpcCount};
}
