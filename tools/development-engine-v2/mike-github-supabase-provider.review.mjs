// Review candidate only. Never imported by the live runner. The host must
// supply distinct trusted token sources, signature verifiers and a durable
// operation admission observer. No default fetch, service key or retry.
import {createHash} from 'node:crypto';
import {decodeMikePngPixels} from './mike-png-pixels.review.mjs';
import {makeGithubStorageRequestReview} from './mike-github-storage-route-binding.review.mjs';
const origin='https://zkmpjxqalntloinlaxmh.supabase.co',bucket='alpha-v2-mike-evidence';
const sha=x=>createHash('sha256').update(x).digest('hex');
const hex=(x,n)=>typeof x==='string'&&x.length===n&&/^[a-f0-9]+$/.test(x);
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
const pins={before:'5881856e33b53e849c36d0ba1b9c598ed49f4388',after:'d39a24009d420f00e1d9bc6b0715f4a326a32069'};
const need=x=>{if(!x)throw Error('restricted Supabase review held')};
const verdict=state=>Object.freeze({state,reviewOnly:true,hold:true,retry:false,acceptedEvidence:false,executionAuthorized:false,providerTerminalProof:false});
async function cancel(r){try{await r?.body?.cancel()}catch{}}
export function makeSupabaseFreshStorageProviderReview({mode,permit,publishableKey,writer,reader,verifyPermit,admitOperation,consumeOperation,request}){
 need(mode==='provider-contract-review-only'&&permit?.assignment==='8019'&&permit?.engine==='github-chromium'&&permit.productionAllowed===false&&permit.additionalSpendCents===0);
 const ref=(x,kind)=>{need(x&&Object.keys(x).length===3&&x.kind===kind&&Number.isSafeInteger(x.ledgerSlot)&&x.ledgerSlot>=1&&x.ledgerSlot<=64&&hex(x.operationDigest,64));return Object.freeze({...x})};
 const writeOperation=ref(permit.writeOperation,'private-create'),readOperation=ref(permit.readOperation,'private-read');
 need(!Object.hasOwn(permit,'operationDigest')&&writeOperation.ledgerSlot<readOperation.ledgerSlot&&writeOperation.operationDigest!==readOperation.operationDigest);
 const p=Object.freeze({...permit,writeOperation,readOperation});
 need(hex(p.runNonce,64)&&hex(p.grantDigest,64)&&hex(p.releaseDigest,64)&&hex(p.planDigest,64)&&hex(p.manifestDigest,64)&&hex(p.captureProofDigest,64)&&hex(p.sha256,64)&&Object.hasOwn(pins,p.phase)&&p.commit===pins[p.phase]&&uuid(p.version)&&[390,820,1440].includes(p.width)&&p.slot===[390,820,1440].indexOf(p.width)+1+(p.phase==='after'?3:0)&&Number.isSafeInteger(p.length)&&p.length>=57&&p.length<=700000);
 need(/^sb_publishable_[A-Za-z0-9_-]{20,200}$/.test(publishableKey??'')&&uuid(writer?.userId)&&uuid(reader?.userId)&&writer.userId!==reader.userId&&[writer.readToken,reader.readToken,writer.verifyToken,reader.verifyToken,verifyPermit,admitOperation,consumeOperation,request].every(f=>typeof f==='function')&&admitOperation!==consumeOperation&&writer.readToken!==reader.readToken&&writer.verifyToken!==reader.verifyToken);
 const w=Object.freeze({...writer}),r=Object.freeze({...reader});
 const key='review-fresh/'+p.runNonce+'/'+p.phase+'/'+p.commit+'/'+p.version+'/'+p.width+'.png';
 const putUrl=origin+'/storage/v1/object/'+bucket+'/'+key,getUrl=origin+'/storage/v1/object/authenticated/'+bucket+'/'+key;
 let writeAttempted=false,readAttempted=false;
 async function authorize(kind,identity,method,url,requestBytes,responseBytes){
  // The independently observed admission must cover the exact sub-operation,
  // including auth/permit overhead elsewhere in the reviewed operation plan.
  // These are application-body caps, NOT provider billing or wire measurements.
  const ref=kind==='write'?p.writeOperation:p.readOperation;
  need(await verifyPermit(p,kind,ref)===true);
  const token=await identity.readToken();
  need(typeof token==='string'&&token.length<12000&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token));
  const v=await identity.verifyToken(token);
  const now=Math.floor(Date.now()/1000);
  need(v?.signatureVerified===true&&v.tokenSha256===sha(token)&&v.iss===origin+'/auth/v1'&&v.sub===identity.userId&&v.aud==='authenticated'&&v.role==='authenticated'&&Number.isSafeInteger(v.exp)&&v.exp>now&&v.exp<=now+3600&&v.revoked===false);
  const operation=makeGithubStorageRequestReview(p,kind,identity.userId);
  need(operation.method===method&&operation.url===url&&operation.requestBytes===requestBytes&&operation.responseBytes===responseBytes&&operation.operationDigest===ref.operationDigest);
  const a=await admitOperation(operation);
  need(a?.status==='persistent-debit-observed'&&a.hold===true&&a.retry===false&&a.executionAuthorized===false&&a.requestDigest===sha(JSON.stringify(operation))&&a.operationDigest===ref.operationDigest&&a.ledgerSlot===ref.ledgerSlot&&a.planDigest===p.planDigest&&hex(a.receiptDigest,64));
  // Read the existing committed lease; consume that exact lease once, never
  // create a second debit. Trusted durable consumer (not a local flag).
  need(await verifyPermit(p,kind,ref)===true&&v.exp>Math.floor(Date.now()/1000));
  const c=await consumeOperation(operation,a.receiptDigest);
  need(c?.status==='fixture-lease-consumed'&&c.requestDigest===a.requestDigest&&c.receiptDigest===a.receiptDigest&&c.operationDigest===ref.operationDigest&&c.ledgerSlot===ref.ledgerSlot&&c.planDigest===p.planDigest&&c.executionAuthorized===false);
  need(await verifyPermit(p,kind,ref)===true&&v.exp>Math.floor(Date.now()/1000));
  return {apikey:publishableKey,Authorization:'Bearer '+token,'Cache-Control':'no-store','Accept-Encoding':'identity'};
 }
 async function putIfAbsent(packet){
  if(writeAttempted)return verdict('held_for_reconciliation');
  try{
   need(packet?.key===key&&packet.createOnly===true&&packet.sha256===p.sha256&&packet.bytes instanceof Uint8Array&&packet.bytes.byteLength===p.length);
   const body=Buffer.from(packet.bytes);need(sha(body)===p.sha256);
   const px=await decodeMikePngPixels(body);need(px.complete===true&&px.decoded===true&&px.width===p.width&&px.height===1000);
   if(writeAttempted)return verdict('held_for_reconciliation');writeAttempted=true;
   const headers=await authorize('write',w,'POST',putUrl,p.length,16384);
   const result=await request(putUrl,{method:'POST',headers:{...headers,'Content-Type':'image/png','x-upsert':'false'},body,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)},{requestBytes:p.length,responseBytes:16384});
   const ok=result?.url===putUrl&&result.redirected===false&&result.ok===true&&[200,201].includes(result.status);
   await cancel(result);need(ok&&await verifyPermit(p,'write',p.writeOperation)===true);
   return verdict('awaiting_independent_readback');
  }catch{return verdict(writeAttempted?'held_for_reconciliation':'denied')}
 }
 async function readback(){
  // Separate read operation may resolve a lost write ACK, never replay POST.
  if(readAttempted)return verdict('held_for_reconciliation');
  readAttempted=true;
  let response;
  try{
   const headers=await authorize('readback',r,'GET',getUrl,0,p.length);
   response=await request(getUrl,{method:'GET',headers:{...headers,Accept:'image/png'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)},{requestBytes:0,responseBytes:p.length});
   need(response?.url===getUrl&&response.redirected===false&&response.ok===true&&response.status===200&&response.headers?.get('content-type')?.split(';')[0].trim()==='image/png'&&response.headers.get('content-encoding')===null&&response.body);
   const declared=response.headers.get('content-length');need(declared===null||declared===String(p.length));
   const stream=response.body.getReader(),bytes=Buffer.alloc(p.length);let n=0,complete=false;
   try{while(true){const {done,value}=await stream.read();if(done){complete=true;break}need(value instanceof Uint8Array&&value.length<=p.length-n);bytes.set(value,n);n+=value.length}}finally{if(!complete)await stream.cancel().catch(()=>{});stream.releaseLock()}
   need(n===p.length&&sha(bytes)===p.sha256);
   const px=await decodeMikePngPixels(bytes);need(px.complete===true&&px.decoded===true&&px.width===p.width&&px.height===1000&&await verifyPermit(p,'readback',p.readOperation)===true);
   return Object.freeze({...verdict('provider_contract_bytes_match'),sha256:p.sha256,pixelDigest:px.pixelDigest,length:n});
  }catch{await cancel(response);return verdict('held_for_reconciliation')}
 }
 return Object.freeze({key,putIfAbsent,readback});
}

