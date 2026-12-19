// Review-only trusted Supabase Storage adapter for Mike 8019.
// All private HTTP credentials are held by the caller's protected runtime.
// No public keys, bearer tokens, paid resources, user input URLs or upserts.
const origin='https://zkmpjxqalntloinlaxmh.supabase.co';
const objectKey='alpha-v2/private-evidence/8019/receipt.json';
const objectUrl=origin+'/storage/v1/object/alpha-v2-mike-evidence/'+objectKey;
const readUrl=origin+'/storage/v1/object/authenticated/alpha-v2-mike-evidence/'+objectKey;
function digestOf(bytes){
 return crypto.subtle.digest('SHA-256',bytes).then(buffer=>
  Array.from(new Uint8Array(buffer),b=>b.toString(16).padStart(2,'0')).join(''));
}
export function makeMikePrivateReceiptStore({fetchAuthenticated}){
 if(typeof fetchAuthenticated!=='function')throw Error('Authenticated private storage transport required');
 const fetchPrivate=(url,options)=>fetchAuthenticated(url,options);
 async function putReceiptIfAbsent(key,bytes,expectedDigest){
  if(key!==objectKey||!(bytes instanceof Uint8Array)||bytes.byteLength<1||
     bytes.byteLength>30000||!/^[a-f0-9]{64}$/.test(expectedDigest??'')||
     await digestOf(bytes)!==expectedDigest)
   throw Error('Invalid immutable private receipt bytes');
  let parsed;
  try{parsed=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}
  catch{throw Error('Malformed immutable private receipt JSON');}
  if(parsed?.version!==1||parsed.assignmentId!=='8019'||
     !/^alpha-v2-recovery-8019-[a-f0-9]{64}$/.test(parsed.instanceId??'')||
     parsed.instanceId!=='alpha-v2-recovery-8019-'+parsed.grantDigest||
     !/^[a-f0-9]{64}$/.test(parsed.visualEvidenceDigest??'')||
     !Array.isArray(parsed.screenshots)||parsed.screenshots.length!==6)
   throw Error('Untrusted immutable receipt identity');
  const response=await fetchPrivate(objectUrl,{
   method:'POST',
   headers:{'Content-Type':'application/json','x-upsert':'false','Cache-Control':'no-store'},
   body:bytes
  });
  if(!response||typeof response.status!=='number')
   throw Error('Private receipt storage response unavailable');
  // The private object has a deterministic key and must never be replaced.
  // A known duplicate is read and byte compared by the finisher; unknown
  // transport errors fail closed because the write outcome is ambiguous.
  if(response.status===409)
   return Object.freeze({created:false,objectKey:key,sha256:expectedDigest});
  if(response.status===400){
   let err;
   try{err=await response.json();}catch{throw Error('Ambiguous private receipt upload');}
   if(err?.error==='Duplicate'||err?.code==='ResourceAlreadyExists'||
      String(err?.statusCode)==='409')
    return Object.freeze({created:false,objectKey:key,sha256:expectedDigest});
   throw Error('Unexpected private storage rejection');
  }
  if(response.ok!==true||![200,201].includes(response.status))
   throw Error('Private receipt upload failed or ambiguous');
  return Object.freeze({created:true,objectKey:key,sha256:expectedDigest});
 }
 async function readReceipt(key){
  if(key!==objectKey)throw Error('Invalid private receipt read path');
  const response=await fetchPrivate(readUrl,{
   method:'GET',
   headers:{'Cache-Control':'no-store','Accept':'application/json'}
  });
  if(response?.status!==200||response.ok!==true||typeof response.arrayBuffer!=='function')
   throw Error('Private receipt read unavailable');
  const advertised=Number(response.headers?.get?.('content-length'));
  if(Number.isFinite(advertised)&&advertised>30000)
   throw Error('Oversized private receipt');
  const bytes=new Uint8Array(await response.arrayBuffer());
  if(bytes.byteLength<1||bytes.byteLength>30000)
   throw Error('Invalid private receipt read bytes');
  return bytes;
 }
 return Object.freeze({putReceiptIfAbsent,readReceipt});
}
