// Review only. The lookup must be backed by the authoritative ledger.
// Reconciliation never creates a reservation or launches work.
import {limits} from './mike-capacity.review.mjs';
export async function reconcileMikeCapacity({grantDigest,estimate},{lookup,verifyAuthorization}){
 if(!/^[a-f0-9]{64}$/.test(grantDigest??'')||!estimate||Object.keys(estimate).length!==Object.keys(limits).length) throw Error('invalid reconciliation');
 const budget=Object.freeze({...estimate});
 for(const k of Object.keys(limits)) if(!Number.isSafeInteger(budget[k])||budget[k]<=0||budget[k]>limits[k]) throw Error('invalid estimate');
 const id='mike-'+grantDigest;
 await verifyAuthorization();
 const row=await lookup(id);
 if(!row||row.requestId!==id||row.authoritative!==true) throw Error('unverified reservation');
 await verifyAuthorization();
 if(row.state==='absent') return Object.freeze({requestId:id,state:'absent',mayLaunch:false});
 if(!row.estimate||Object.keys(row.estimate).length!==Object.keys(limits).length||Object.keys(limits).some(k=>row.estimate[k]!==budget[k])) throw Error('reservation mismatch');
 if(!['held','terminal','settled'].includes(row.state)) throw Error('unknown reservation state');
 return Object.freeze({requestId:id,state:row.state,mayLaunch:false});
}
