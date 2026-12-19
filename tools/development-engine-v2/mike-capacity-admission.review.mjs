// Review-only boundary. Reservation port must use the atomic database ledger.
import {limits} from './mike-capacity.review.mjs';
export async function admitMikeRecovery({grantDigest,estimate},{reserve,verifyAuthorization,execute}){
 if(!/^[a-f0-9]{64}$/.test(grantDigest??'')||!estimate||Object.keys(estimate).length!==Object.keys(limits).length) throw Error('invalid admission');
 for(const k of Object.keys(limits)) if(!Number.isSafeInteger(estimate[k])||estimate[k]<=0||estimate[k]>limits[k]) throw Error('invalid estimate '+k);
 const budget=Object.freeze({...estimate});
 await verifyAuthorization();
 const admitted=await reserve('mike-'+grantDigest,budget);
 if(admitted!==true) throw Error('capacity unavailable or already reserved');
 await verifyAuthorization();
 // Keep reservation on all failures until independently verified settlement.
 return execute();
}
