import {MAX_OVERNIGHT_ASSIGNMENTS} from '../batch-identity.mjs';
// Protected PostgreSQL adapter contract for the future overnight runner.
// This adapter calls ONLY the narrowly delegated SECURITY DEFINER functions.
// It does not install any functions, grant database permissions, or expose
// credentials to browser clients. Runtime wiring stays disabled by default.
const BATCH=/^\d{3,6}$/;
const DIGEST=/^[a-f0-9]{64}$/;
const TASK=/^\d{4,12}$/;
const LEASE=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
export function makeOvernightClaimPorts({env,postgresFactory,enabled=false}){
 if(typeof env?.ALPHA_V2_QUEUE?.connectionString!=='string'||
  !env.ALPHA_V2_QUEUE.connectionString.trim()||typeof postgresFactory!=='function')
  throw Error('Protected overnight database connection unavailable');
 const withSql=async callback=>{
  if(enabled!==true)throw Error('Overnight database operations are disabled');
  const sql=postgresFactory(env.ALPHA_V2_QUEUE.connectionString,{
   max:1,prepare:false,fetch_types:false,connect_timeout:10
  });
  if(typeof sql!=='function'||typeof sql.end!=='function')
   throw Error('Protected overnight database client unavailable');
  try{return await callback(sql)}finally{await sql.end({timeout:5})}
 };
 return Object.freeze({
  // Current implementation reads only an exact, separately authorized
  // manifest receipt. It never provisions or signs a grant.
  loadCheckpoint:async batchId=>{
   if(typeof batchId!=='string'||!BATCH.test(batchId)||batchId==='002')
    throw Error('Overnight checkpoint batch scope rejected');
   return withSql(async sql=>{
    const rows=await sql`select * from engine_v2.overnight_read_checkpoint(
     ${batchId})`;
    if(rows.length!==1||rows[0]?.batch_id!==batchId||
     typeof rows[0]?.checkpoint!=='object'||!rows[0]?.checkpoint||
     rows[0]?.checkpoint?.batchId!==batchId)
     throw Error('Protected checkpoint receipt missing');
    return rows[0].checkpoint;
   });
  },
  claimExpected:async input=>{
   if(typeof input?.batchId!=='string'||!BATCH.test(input.batchId)||
    !DIGEST.test(input.manifestDigest??'')||
    !Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0||
    !Number.isInteger(input.position)||input.position<1||input.position>MAX_OVERNIGHT_ASSIGNMENTS||
    typeof input.assignmentId!=='string'||!TASK.test(input.assignmentId)||
    BigInt(input.assignmentId)<8000n||
    !['claim','retry'].includes(input.mode)||
    input.maxSpendCents!==0||input.productionAllowed!==false)
    throw Error('Overnight atomic claim scope rejected');
   return withSql(async sql=>{
    const rows=await sql`select * from engine_v2.overnight_claim_expected(
     ${input.batchId},${input.manifestDigest},
     ${input.expectedRevision},${input.position},
     ${input.assignmentId},${input.mode})`;
    if(rows.length!==1||!['claimed','already-claimed'].includes(rows[0]?.state))
     throw Error('Protected claim result unavailable');
    if(rows[0].state==='already-claimed')return {state:'already-claimed'};
    if(rows[0].batch_id!==input.batchId||
     rows[0].manifest_digest!==input.manifestDigest||
     rows[0].task_position!==input.position||
     typeof rows[0].lease!=='string'||!rows[0].lease)
     throw Error('Protected claim receipt mismatch');
    return {state:'claimed',batchId:rows[0].batch_id,
     manifestDigest:rows[0].manifest_digest,position:rows[0].task_position,
     lease:rows[0].lease};
   });
  },
  finishExpected:async input=>{
   if(input?.batchId!=='0800'||input.assignmentId!=='8018'||input.position!==1||
    !DIGEST.test(input.manifestDigest??'')||!LEASE.test(input.lease??'')||
    !Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<1||
    input.receipt?.assignmentId!=='8018'||input.receipt.verified!==true||
    !DIGEST.test(input.receipt.digest??''))
    throw Error('Overnight completion scope rejected');
   return withSql(async sql=>{
    const [row,...extra]=await sql`select engine_v2.overnight_finish_verified_0800(
     ${input.manifestDigest},${input.expectedRevision},${input.lease}::uuid,
     ${JSON.stringify(input.receipt)}::jsonb) as completion`;
    const saved=row?.completion;
    if(extra.length||saved?.assignmentId!==input.assignmentId||saved.status!=='verified'||
     saved.digest!==input.receipt.digest||saved.leased!==false||
     saved.revision!==input.expectedRevision+1)
     throw Error('Protected completion receipt mismatch');
    return saved;
   });
  },
  reconcileLease:async input=>{
   if(typeof input?.batchId!=='string'||!BATCH.test(input.batchId)||
    !Number.isInteger(input.position)||input.position<1||input.position>MAX_OVERNIGHT_ASSIGNMENTS)
    throw Error('Overnight lease read scope rejected');
   return withSql(async sql=>{
    const rows=await sql`select * from engine_v2.overnight_reconcile_lease(
     ${input.batchId},${input.position})`;
    if(rows.length!==1||rows[0]?.batch_id!==input.batchId||
     rows[0]?.task_position!==input.position||
     !['running','verified','blocked','lost'].includes(rows[0]?.status))
     throw Error('Protected lease receipt mismatch');
    return {batchId:rows[0].batch_id,position:rows[0].task_position,
     status:rows[0].status};
   });
  }
 });
}
