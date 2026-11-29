// Restricted Batch 001 database adapter. Uses the existing Hyperdrive SQL client.
export function pilotQueue(sql){
 return {
 async claim(batchId,client){
 if(batchId!=='001'||client!=='mike')throw Error('Outside pilot scope');
 const rows=await sql`select * from engine_v2.pilot001_claim()`;
 if(!rows.length)return null;
 if(rows.length!==1||rows[0].attempt!==1)throw Error('Unexpected claim');
 return {batchId,client,position:rows[0].task_position,lease:'attempt-1'};
 },
 async finish(claim,result){
 if(claim.batchId!=='001'||claim.client!=='mike'||claim.lease!=='attempt-1'||!['verified','blocked'].includes(result.status))throw Error('Invalid completion');
 const rows=await sql`select engine_v2.pilot001_finish(${claim.position},1,${result.status==='verified'},${result.evidence}) as accepted`;
 if(rows[0]?.accepted!==true)throw Error('Completion rejected');
 }
 };
}

export function durablePilotQueue(sql) {
  return {
    async claimExpected(position) {
      if (!Number.isInteger(position) || position < 2 || position > 10) throw Error('Outside continuation scope');
      return sql.begin(async tx => {
        const claim = await pilotQueue(tx).claim('001', 'mike');
        if (claim && claim.position !== position) throw Error('Unexpected queue position; claim rolled back');
        return claim;
      });
    },
    finish: (claim, result) => pilotQueue(sql).finish(claim, result)
  };
}
