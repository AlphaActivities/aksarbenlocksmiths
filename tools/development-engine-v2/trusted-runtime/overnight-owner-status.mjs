import {MAX_OVERNIGHT_ASSIGNMENTS} from '../batch-identity.mjs';
// Read only owner Command Center status boundary.
// Authentication must be verified by a private runtime port, never from request JSON.
const batchPattern=/^\d{3,6}$/;
const allowedColumns=[
 'batch_id','revision','enabled','total_tasks','queued_tasks',
 'running_tasks','verified_tasks','retryable_tasks','blocked_tasks','updated_at'
];
export async function readOvernightOwnerStatus({batchId,ports}={}){
 if(typeof batchId!=='string'||!batchPattern.test(batchId)||batchId==='002'||
  typeof ports?.requireOwner!=='function'||
  typeof ports?.readStatusSummary!=='function')
  throw Error('Protected overnight owner status inputs unavailable');
 const authorized=await ports.requireOwner();
 if(authorized!==true)throw Error('Owner authentication required');
 const rows=await ports.readStatusSummary(batchId);
 if(!Array.isArray(rows)||rows.length>1)
  throw Error('Protected overnight status query failed');
 if(rows.length===0)return Object.freeze({batchId,state:'not-registered',
  total:0,verified:0,productionAllowed:false});
 const row=rows[0];
 if(!row||typeof row!=='object'||Array.isArray(row)||
  Object.keys(row).sort().join('|')!==allowedColumns.slice().sort().join('|')||
  row.batch_id!==batchId||!Number.isSafeInteger(row.revision)||
  row.revision<0||typeof row.enabled!=='boolean'||
  ![row.total_tasks,row.queued_tasks,row.running_tasks,row.verified_tasks,
    row.retryable_tasks,row.blocked_tasks].every(x=>Number.isInteger(x)&&x>=0)||
  row.total_tasks<1||row.total_tasks>MAX_OVERNIGHT_ASSIGNMENTS||row.running_tasks>1||
  (row.enabled===false&&row.running_tasks>0)||
  row.total_tasks!==row.queued_tasks+row.running_tasks+
   row.verified_tasks+row.retryable_tasks+row.blocked_tasks)
  throw Error('Untrusted overnight status readback rejected');
 return Object.freeze({
  batchId,state:row.enabled?'registered':'disabled',
  revision:row.revision,total:row.total_tasks,
  queued:row.queued_tasks,running:row.running_tasks,
  verified:row.verified_tasks,retryable:row.retryable_tasks,
  blocked:row.blocked_tasks,
  productionAllowed:false,additionalSpendCents:0
 });
}
