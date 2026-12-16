import test from 'node:test';
import assert from 'node:assert/strict';
import {makeMikeRecoveryDatabasePorts} from './mike-recovery-database.review.mjs';
const grantDigest='a'.repeat(64), digest='b'.repeat(64);
const input={assignmentId:'8019',instanceId:'alpha-v2-recovery-8019-'+grantDigest,grantDigest,digest,lease:'12345678-1234-1234-1234-123456789abc',objectKey:'alpha-v2/private-evidence/8019/receipt.json'};
function fixture(result={assignmentId:'8019',status:'verified',visualEvidenceDigest:digest},badRole=false){
 const calls=[];
 const postgres=(connection)=>{
  const sql=async(strings,...values)=>{
   calls.push({connection,query:strings.join('?'),values});
   if(strings.join('').includes('current_user')) return [{login:badRole?'wrong':'alpha_v2_mike_finisher_hd',can_register:false,can_finish:true,can_mutate_tables:false}];
   return [{result}];
  };
  sql.end=async()=>{};
  return sql;
 };
 return {calls,ports:makeMikeRecoveryDatabasePorts({MIKE_EVIDENCE_REGISTRAR_DB:{connectionString:'registrar'},MIKE_EVIDENCE_FINISHER_DB:{connectionString:'finisher'}},postgres)};
}
test('valid completion uses only finisher connection',async()=>{
 const {calls,ports}=fixture();
 assert.equal((await ports.finish(input)).status,'verified');
 assert.equal(calls.length,2);
 assert.ok(calls.every(c=>c.connection==='finisher'));
 assert.match(calls[1].query,/command_center_finish_mike_recovery/);
});
for(const [key,value] of Object.entries({assignmentId:'8020',instanceId:'wrong',grantDigest:'bad',digest:'bad',lease:'bad',objectKey:'other'})){
 test('rejects invalid '+key+' before database access',async()=>{
  const {calls,ports}=fixture();
  await assert.rejects(ports.finish({...input,[key]:value}),/Invalid recovery/);
  assert.equal(calls.length,0);
 });
}
test('rejects mismatched receipt digest',async()=>{
 const {ports}=fixture({assignmentId:'8019',status:'verified',visualEvidenceDigest:'c'.repeat(64)});
 await assert.rejects(ports.finish(input),/not verified/);
});
test('rejects wrong database role before completion',async()=>{
 const {ports,calls}=fixture(undefined,true);
 await assert.rejects(ports.finish(input),/capability mismatch/);
 assert.equal(calls.length,1);
});
