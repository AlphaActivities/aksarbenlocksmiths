// Dynamic queue adapter; requires a separately reviewed database migration.
import {validateIntake} from '../dynamic-intake.mjs';
export function dynamicQueue(sql, approved) {
  const manifest=structuredClone(approved);
  validateIntake(manifest,manifest);
  const id=manifest.batchId;
  return {
    async submit(input) {
      validateIntake(input,manifest);
      const rows=await sql`select engine_v2.dynamic_submit(${id},${JSON.stringify(manifest)}::text::jsonb) as accepted`;
      if(rows.length!==1||rows[0].accepted!==true) throw Error('Submission rejected');
    },
    async claimExpected(position) {
      if(!Number.isInteger(position)||position<1||position>manifest.tasks.length) throw Error('Invalid position');
      return sql.begin(async tx=>{
        const rows=await tx`select * from engine_v2.dynamic_claim(${id},${position})`;
        if(!rows.length)return null;
        const r=rows[0];
        if(rows.length!==1||r.batch_id!==id||r.task_position!==position||typeof r.lease!=='string'||!r.lease)throw Error('Claim mismatch');
        return {batchId:id,client:'mike',position,lease:r.lease};
      });
    },
    async readVerified(position) {
      if(!Number.isInteger(position)||position<1||position>manifest.tasks.length) throw Error('Invalid position');
      const rows=await sql`select * from engine_v2.dynamic_verified(${id},${position})`;
      if(!rows.length)return null;
      if(rows.length!==1||rows[0].batch_id!==id||rows[0].task_position!==position||typeof rows[0].evidence!=='string')throw Error('Verified receipt mismatch');
      return JSON.parse(rows[0].evidence);
    },
    async finish(claim,result) {
      if(claim.batchId!==id||claim.client!=='mike'||!Number.isInteger(claim.position)||claim.position<1||claim.position>manifest.tasks.length||typeof claim.lease!=='string'||!claim.lease||!['verified','blocked'].includes(result.status)||typeof result.evidence!=='string'||!result.evidence.trim())throw Error('Invalid completion');
      const rows=await sql`select engine_v2.dynamic_finish(${id},${claim.position},${claim.lease}::uuid,${result.status},${result.evidence}) as accepted`;
      if(rows.length!==1||rows[0].accepted!==true)throw Error('Completion rejected');
    }
  };
}
