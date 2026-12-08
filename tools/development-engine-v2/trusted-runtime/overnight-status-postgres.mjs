// Private read only database transport, not a public API endpoint.
// Must be composed with readOvernightOwnerStatus requireOwner gate.
const BATCH=/^\d{3,6}$/;
export function makeOvernightStatusPostgres({env,postgresFactory}={}){
 if(typeof env?.ALPHA_V2_QUEUE?.connectionString!=='string'||
  !env.ALPHA_V2_QUEUE.connectionString.trim()||
  typeof postgresFactory!=='function')
  throw Error('Protected overnight status database binding missing');
 return Object.freeze({
  readStatusSummary:async(batchId)=>{
   if(typeof batchId!=='string'||!BATCH.test(batchId)||batchId==='002')
    throw Error('Private overnight status batch scope rejected');
   const sql=postgresFactory(env.ALPHA_V2_QUEUE.connectionString,{
    max:1,prepare:false,fetch_types:false,connect_timeout:10
   });
   if(typeof sql!=='function'||typeof sql.end!=='function')
    throw Error('Private overnight status SQL client unavailable');
   try{
    const rows=await sql`select * from engine_v2.overnight_status_summary(
     ${batchId})`;
    if(!Array.isArray(rows)||rows.length>1)
     throw Error('Protected overnight status query ambiguous');
    return rows.map(row=>{
     if(!row||typeof row!=='object'||Array.isArray(row))return row;
     const revision=row.revision;
     // PostgreSQL bigint can arrive as a decimal string. Preserve malformed
     // and unsafe values for the owner boundary to reject, never round them.
     if(typeof revision==='string'&&/^(0|[1-9][0-9]*)$/.test(revision)){
      const parsed=Number(revision);
      if(Number.isSafeInteger(parsed))return {...row,revision:parsed};
     }
     return row;
    });
   }finally{await sql.end({timeout:5})}
  }
 });
}
