// Review only. Inject a separately restricted database connection.
export function makeMikeCapacityReservation(sql){
 if(typeof sql!=='function') throw Error('missing capacity database');
 return async function reserve(id,estimate){
  if(!/^mike-[a-f0-9]{64}$/.test(id)) throw Error('invalid reservation identity');
  const rows=await sql`select engine_v2.reserve_mike_capacity(${id}::text,${JSON.stringify(estimate)}::jsonb) as allowed`;
  if(!Array.isArray(rows)||rows.length!==1||typeof rows[0]?.allowed!=='boolean') throw Error('invalid reservation result');
  return rows[0].allowed;
 };
}

export function makeMikeCapacityLookup(sql){
 if(typeof sql!=='function') throw Error('missing capacity database');
 return async function lookup(id){
  if(!/^mike-[a-f0-9]{64}$/.test(id)) throw Error('invalid reservation identity');
  const rows=await sql`select request_id,estimate,settled_at from engine_v2.mike_capacity_reservation where request_id=${id}::text`;
  if(!Array.isArray(rows)||rows.length>1) throw Error('invalid lookup result');
  if(rows.length===0) return {requestId:id,authoritative:true,state:'absent'};
  const row=rows[0];
  if(row.request_id!==id||!row.estimate||row.settled_at===undefined) throw Error('invalid ledger row');
  return {requestId:id,authoritative:true,state:row.settled_at===null?'held':'settled',estimate:row.estimate};
 };
}


// Review only. This RPC validates the existing hold, it does not allocate
// another reservation or grant permission to start a provider workflow.
export function makeMikeCapacityResume(sql){
 if(typeof sql!=='function') throw Error('missing capacity database');
 return async function resume(id,estimate){
  if(!/^mike-[a-f0-9]{64}$/.test(id)) throw Error('invalid reservation identity');
  const rows=await sql`select engine_v2.resume_mike_capacity(${id}::text,${JSON.stringify(estimate)}::jsonb) as allowed`;
  if(!Array.isArray(rows)||rows.length!==1||typeof rows[0]?.allowed!=='boolean') throw Error('invalid resume result');
  return rows[0].allowed;
 };
}
