// Review-only bounded transport for an already authenticated HTTP response.
export async function readBoundedCapture(response, limit=16000000){
 if(!Number.isSafeInteger(limit)||limit<24||limit>16000000) throw new Error('Invalid capture limit');
 if(response?.status!==200||response.redirected||!response.body) throw new Error('Invalid capture response');
 const reader=response.body.getReader();
 let total=0; const chunks=[];
 try {
  const length=response.headers.get('content-length');
  if(length!==null&&(!/^\d+$/.test(length)||Number(length)>limit)) throw new Error('Invalid capture length');
  while(true){
   const {done,value}=await reader.read();
   if(done)break;
   if(!(value instanceof Uint8Array)||value.byteLength>limit-total)throw new Error('Capture exceeds limit');
   total+=value.byteLength; chunks.push(Buffer.from(value));
  }
  if(length!==null&&Number(length)!==total)throw new Error('Capture length mismatch');
  if(total<24)throw new Error('Capture too short');
  return Buffer.concat(chunks,total);
 } catch(error){try{await reader.cancel();}catch{} throw error;}
 finally{reader.releaseLock();}
}
