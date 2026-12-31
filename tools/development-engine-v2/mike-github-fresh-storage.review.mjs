// Review-only transport. Trusted controller owns the two separately restricted
// transports. Never invoke from candidate code. No credentials or live origin.
import {createHash} from 'node:crypto';
const hash=b=>createHash('sha256').update(b).digest('hex');
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const pattern=/^review-fresh\/[a-f0-9]{64}\/(before|after)\/[a-f0-9]{40}\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\/(390|820|1440)\.png$/;
const fail=()=>{throw Error('private evidence transport held')};
export function makeFreshStorageReview({mode,origin,bucket,key,length,digest,writeAuthenticated,readAuthenticated,verifyAuthorization}){
 if(mode!=='disposable-fixture-only'||origin!=='https://storage-fixture.invalid'||bucket!=='private-fixture'||!pattern.test(key)||!Number.isSafeInteger(length)||length<57||length>700000||!hex(digest)||[writeAuthenticated,readAuthenticated,verifyAuthorization].some(f=>typeof f!=='function')||writeAuthenticated===readAuthenticated)fail();
 const base=origin+'/storage/v1/object/';
 const writeUrl=base+bucket+'/'+key,readUrl=base+'authenticated/'+bucket+'/'+key;
 let attempted=false;
 async function putIfAbsent(packet){
  if(attempted||packet?.key!==key||packet.createOnly!==true||packet.sha256!==digest||!(packet.bytes instanceof Uint8Array)||packet.bytes.length!==length)fail();
  const body=Buffer.from(packet.bytes);if(hash(body)!==digest)fail();
  if(await verifyAuthorization('write')!==true||attempted)fail();attempted=true;
  const response=await writeAuthenticated(writeUrl,{method:'POST',redirect:'error',headers:{'Content-Type':'image/png','x-upsert':'false','Cache-Control':'no-store'},body});
  if(response?.redirected!==false||response.url!==writeUrl||response.ok!==true||![200,201].includes(response.status))fail();
  return true; // Write acknowledgement only. Never a receipt or verification.
 }
 async function readback(){
  if(await verifyAuthorization('readback')!==true)fail();
  const response=await readAuthenticated(readUrl,{method:'GET',redirect:'error',headers:{'Cache-Control':'no-store','Accept':'image/png'}});
  if(response?.redirected!==false||response.url!==readUrl||response.status!==200||response.ok!==true||response.headers?.get('content-type')!=='image/png'||response.headers?.get('content-encoding')!==null||response.headers?.get('content-length')!==String(length)||typeof response.body?.getReader!=='function')fail();
  const reader=response.body.getReader();const bytes=Buffer.alloc(length);let n=0,complete=false;
  try{while(true){const {done,value}=await reader.read();if(done){complete=true;break}if(!(value instanceof Uint8Array)||value.length>length-n)fail();bytes.set(value,n);n+=value.length}}finally{if(!complete)await reader.cancel().catch(()=>{});reader.releaseLock()}
  if(n!==length||hash(bytes)!==digest)fail();
  return Object.freeze({status:'fixture-bytes-match',reviewOnly:true,acceptedEvidence:false,executionAuthorized:false,hold:true,sha256:digest});
 }
 return Object.freeze({putIfAbsent,readback});
}
