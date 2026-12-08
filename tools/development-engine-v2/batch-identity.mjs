// Stable reusable batch instance naming, not an authorization mechanism.
// The caller must independently verify signed scope and durable registration.
const BATCH=/^\d{3,6}$/;
export function activationInstanceId(batchId){
 if(typeof batchId!=='string'||!BATCH.test(batchId))throw Error('Invalid immutable batch identity');
 // Preserve the already deployed synthetic 906 replay version.
 return 'alpha-v2-activation-'+batchId+(batchId==='906'?'-v2':'-v1');
}
export function contiguousEngineeringAssignments({first=8000,count=1}={}){
 if(!Number.isSafeInteger(first)||first<8000||!Number.isInteger(count)||count<1||
 count>300||first+count-1>999999999999)throw Error('Engineering assignment range rejected');
 return Array.from({length:count},(_,i)=>String(first+i));
}
