// Review only: injected trusted provider adapters, not client supplied telemetry.
import {limits} from './mike-capacity.review.mjs';
export async function collectMikeCapacity({readProvider,now=Date.now}){
 if(typeof readProvider!=='function') throw Error('trusted provider required');
 const start=now(), snapshots=[];
 for(const resource of Object.keys(limits)){
  const s=await readProvider(resource);
  if(!s||s.resource!==resource||s.scope!=='account-wide'||s.authoritative!==true||!Number.isSafeInteger(s.used)||s.used<0||!Number.isSafeInteger(s.observedAt)||s.observedAt>now()||s.observedAt<start-60000) throw Error('unverified capacity '+resource);
  snapshots.push({resource,used:s.used,observedAt:s.observedAt});
 }
 const end=now();
 if(snapshots.some(s=>s.observedAt<end-60000||s.observedAt>end)) throw Error('expired capacity collection');
 return snapshots;
}
