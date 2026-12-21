// Review-only trusted telemetry boundary. No provider credentials or live writes.
import {limits} from './mike-capacity.review.mjs';
export async function collectMikeCapacity({readers,scopes,now}) {
 if(!Number.isSafeInteger(now)||!readers||!scopes) throw new Error('invalid telemetry configuration');
 const usage={}; let observedAt=now;
 for(const resource of Object.keys(limits)){
  if(typeof readers[resource]!=='function'||typeof scopes[resource]!=='string'||!scopes[resource]) throw new Error('missing provider '+resource);
  const r=await readers[resource]();
  if(!r||r.resource!==resource||r.scope!==scopes[resource]||r.complete!==true||!Number.isSafeInteger(r.used)||r.used<0||!Number.isSafeInteger(r.observedAt)||r.observedAt>now||now-r.observedAt>60000) throw new Error('untrusted telemetry '+resource);
  usage[resource]=r.used; observedAt=Math.min(observedAt,r.observedAt);
 }
 return {usage,observedAt};
}
