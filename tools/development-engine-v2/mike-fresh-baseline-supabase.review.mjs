import {readBoundedCapture} from './mike-bounded-capture-transport.review.mjs';
import {makePrivateBaselinePort} from './mike-fresh-baseline-private-port.review.mjs';
const origin='https://zkmpjxqalntloinlaxmh.supabase.co';
const bucket='alpha-v2-mike-evidence';
const prefix='fresh-baseline-review/8019/82c04237483c2e89478310e3517e2cfc4ab3d7c7e4bf38b46b5d1c802251c43c/';
export function makeSupabaseBaselineReader({publishableKey,readUserToken,readVerifiedCaptureDigest,fetchImpl=fetch}){
 if(!/^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey)||typeof readUserToken!=='function')throw new Error('Restricted authentication required');
 async function request(path){
  const token=await readUserToken();
  if(typeof token!=='string'||!/^[-_A-Za-z0-9]+\.[-_A-Za-z0-9]+\.[-_A-Za-z0-9]+$/.test(token))throw new Error('User token required');
  const r=await fetchImpl(origin+'/storage/v1/'+path,{method:'GET',headers:{apikey:publishableKey,Authorization:'Bearer '+token},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
  if(r.status!==200){await r.body?.cancel();throw new Error('Private storage request rejected');}
  return r;
 }
 async function bounded(r,max){
  const reader=r.body?.getReader();
  if(!reader)throw new Error('Missing response stream');
  const chunks=[];let size=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max)throw new Error('Storage response too large');chunks.push(Buffer.from(value));}return Buffer.concat(chunks,size);}
  finally{try{await reader.cancel();}finally{reader.releaseLock();}}
 }
 return makePrivateBaselinePort({
  readBucketMetadata:async id=>{if(id!==bucket)throw new Error('Wrong bucket');return JSON.parse((await bounded(await request('bucket/'+bucket),65536)).toString('utf8'));},
  downloadBounded:async(id,key,max)=>{if(id!==bucket||![390,820,1440].some(w=>key===prefix+w+'.png')||max!==16000000)throw new Error('Wrong capture scope');return readBoundedCapture(await request('object/authenticated/'+bucket+'/'+key),max);},
  readVerifiedCaptureDigest
 });
}
