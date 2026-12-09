// Stable reusable batch instance naming, not an authorization mechanism.
// The caller must independently verify signed scope and durable registration.
export const MAX_OVERNIGHT_ASSIGNMENTS=1000;
const BATCH=/^\d{3,6}$/;
export function activationInstanceId(batchId){
 if(typeof batchId!=='string'||!BATCH.test(batchId))throw Error('Invalid immutable batch identity');
 // Preserve the already deployed synthetic 906 replay version.
 return 'alpha-v2-activation-'+batchId+(batchId==='906'?'-v2':'-v1');
}
export function contiguousEngineeringAssignments({first=8000,count=1}={}){
 if(!Number.isSafeInteger(first)||first<8000||!Number.isInteger(count)||count<1||
 count>MAX_OVERNIGHT_ASSIGNMENTS||first+count-1>999999999999)throw Error('Engineering assignment range rejected');
 return Array.from({length:count},(_,i)=>String(first+i));
}


// The live Command Center displays historical synthetic batches 900 through
// 999 as Lab Tests 8000 through 8099. Their signed technical batch IDs
// remain unchanged. A new overnight ASSIGNMENT 8000 is a different record:
// never merge both kinds using the bare displayed number as a database key.
export function engineeringLabTestReference(technicalBatchId){
 if(typeof technicalBatchId!=='string'||!/^9[0-9]{2}$/.test(technicalBatchId))
  throw Error('Invalid immutable engineering laboratory test identity');
 const displayId=String(8000+Number(technicalBatchId)-900);
 return Object.freeze({kind:'engineering-lab-test',technicalBatchId,displayId,
  canonicalKey:'lab-batch:'+technicalBatchId,label:'Lab Test '+displayId});
}
export function overnightAssignmentReference(assignmentId){
 if(typeof assignmentId!=='string'||!/^[1-9][0-9]{3,11}$/.test(assignmentId)||
  BigInt(assignmentId)<8000n||BigInt(assignmentId)>999999999999n)
  throw Error('Invalid immutable overnight assignment identity');
 return Object.freeze({kind:'overnight-assignment',assignmentId,displayId:assignmentId,
  canonicalKey:'overnight-assignment:'+assignmentId,label:'Assignment '+assignmentId});
}
export function auditEngineeringLabAliases(batchIds){
 if(!Array.isArray(batchIds)||batchIds.length>100)
  throw Error('Invalid engineering laboratory history');
 const records=batchIds.map(engineeringLabTestReference);
 if(new Set(records.map(x=>x.canonicalKey)).size!==records.length)
  throw Error('Duplicate technical laboratory batch');
 const sorted=records.sort((a,b)=>Number(a.displayId)-Number(b.displayId));
 const max=sorted.length?Number(sorted.at(-1).displayId):7999;
 const missing=[];
 for(let n=8000;n<max;n++)if(!sorted.some(r=>Number(r.displayId)===n))
  missing.push(String(n));
 return Object.freeze({count:sorted.length,
  occupiedLabDisplayIds:Object.freeze(sorted.map(r=>r.displayId)),
  missingLabDisplayIds:Object.freeze(missing),
  nextLabDisplayId:max<8099?String(max+1):null});
}
