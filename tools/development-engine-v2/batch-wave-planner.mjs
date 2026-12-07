// Planning and status reconciliation only. No batch registration, AI inference, or publishing.
const MAX_IDENTIFIER=999999999999n;
const terminal=new Set(['verified','blocked']);
export function planSequentialWaves({improvements,firstBatchId=1000,maxTasksPerBatch=2}){
 if(!Number.isSafeInteger(improvements)||improvements<1||improvements>10000)throw Error('Unreasonable improvement count');
 if(!Number.isSafeInteger(firstBatchId)||firstBatchId<100||BigInt(firstBatchId)>MAX_IDENTIFIER)throw Error('Invalid first batch ID');
 if(!Number.isSafeInteger(maxTasksPerBatch)||maxTasksPerBatch<1||maxTasksPerBatch>300)throw Error('Database task position limit exceeded');
 const count=Math.ceil(improvements/maxTasksPerBatch);
 if(BigInt(firstBatchId)+BigInt(count)-1n>MAX_IDENTIFIER)throw Error('Batch ID allocation exhausted');
 const waves=[];
 for(let i=0;i<count;i++){
  const start=i*maxTasksPerBatch+1,stop=Math.min(improvements,start+maxTasksPerBatch-1);
  waves.push(Object.freeze({batchId:String(firstBatchId+i),firstImprovement:start,lastImprovement:stop,count:stop-start+1,dependsOnBatch:i?String(firstBatchId+i-1):null}));
 }
 return Object.freeze(waves);
}
export function reconcileWaves(waves,receipts=new Map()){
 if(!Array.isArray(waves)||!(receipts instanceof Map))throw Error('Invalid wave evidence');
 let verified=0,blocked=0,running=0,queued=0,completedWaves=0,firstUnfinished=null;
 const seen=new Set();
 for(const wave of waves){
  if(seen.has(wave.batchId))throw Error('Duplicate wave');
  seen.add(wave.batchId);
  const receipt=receipts.get(wave.batchId);
  if(!receipt){queued+=wave.count;firstUnfinished??=wave.batchId;continue}
  if(!Array.isArray(receipt)||receipt.length!==wave.count)throw Error('Receipt completeness mismatch');
  for(const state of receipt){
   if(!['queued','running','verified','blocked'].includes(state))throw Error('Invalid durable state');
   if(state==='verified')verified++;else if(state==='blocked')blocked++;else if(state==='running')running++;else queued++;
  }
  if(receipt.every(x=>x==='verified'))completedWaves++;
  else firstUnfinished??=wave.batchId;
 }
 const total=waves.reduce((s,x)=>s+x.count,0);
 if(verified+blocked+running+queued!==total)throw Error('Inconsistent progress');
 const percent=total?Math.floor(100*verified/total):0;
 return Object.freeze({total,verified,blocked,running,queued,completedWaves,totalWaves:waves.length,percent,firstUnfinished});
}
export function nextRunnableWave(waves,receipts=new Map()){
 for(let i=0;i<waves.length;i++){
  const wave=waves[i],previous=i>0?receipts.get(waves[i-1].batchId):null;
  if(i>0&&(!previous||previous.some(x=>x!=='verified')))return null;
  const current=receipts.get(wave.batchId);
  if(!current)return wave;
  if(current.some(state=>state==='blocked'||state==='running'))return null;
  if(current.every(state=>state==='verified'))continue;
  return null; // partially registered batches require durable recovery, never blind replay
 }
 return null;
}
export function validateWaveAgainstGrant(waves,grant){
 if(!Array.isArray(waves)||!grant||!Number.isInteger(grant.maxTasks)||grant.maxTasks<1||grant.maxTasks>300)
  throw Error('Signed grant task bounds required');
 if(waves.some(x=>x.count>grant.maxTasks))throw Error('Wave exceeds signed grant task limit');
 if(grant.rules?.productionAllowed!==false||grant.rules?.additionalSpend!==0||grant.rules?.stagingOnlyAfterTests!==true)
  throw Error('Wave grant protective rules missing');
 return true;
}
