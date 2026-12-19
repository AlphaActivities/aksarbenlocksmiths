// Review-only admission policy. Usage and reservations must come from a trusted atomic ledger.
export const limits=Object.freeze({databaseBytes:400000000,storageBytes:800000000,requests:80000,workflowSteps:2400,browserMs:480000});
export function assessCapacity({usage,reserved,estimate,observedAt,now}) {
 if(!Number.isSafeInteger(now)||!Number.isSafeInteger(observedAt)||observedAt>now||now-observedAt>60000) return {allowed:false,reason:'stale telemetry'};
 for(const key of Object.keys(limits)){
  const values=[usage?.[key],reserved?.[key],estimate?.[key]];
  if(values.some(v=>!Number.isSafeInteger(v)||v<0)) return {allowed:false,reason:'invalid '+key};
  if(values.reduce((a,b)=>a+b,0)>limits[key]) return {allowed:false,reason:'capacity '+key};
 }
 return {allowed:true};
}
