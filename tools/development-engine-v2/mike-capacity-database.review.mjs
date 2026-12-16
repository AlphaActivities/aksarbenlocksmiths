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
