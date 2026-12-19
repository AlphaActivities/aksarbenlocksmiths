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

test('read only completion lookup verifies actual matching persisted claim and receipt',async()=>{
 const rows=[{assignment_id:'8019',replacement_instance_id:input.instanceId,recovery_grant_digest:grantDigest,
  visual_evidence_digest:digest,receipt_key:input.objectKey,state:'completed'}];
 const calls=[];const postgres=connection=>{
  const sql=async(strings,...values)=>{
   calls.push({connection,query:strings.join('?'),values});
   if(strings.join('').includes('current_user')) return [{login:'alpha_v2_mike_finisher_hd',can_register:false,can_finish:true,can_mutate_tables:false}];
   return rows;
  };sql.end=async()=>{};return sql;
 };
 const ports=makeMikeRecoveryDatabasePorts({MIKE_EVIDENCE_REGISTRAR_DB:{connectionString:'registrar'},
 MIKE_EVIDENCE_FINISHER_DB:{connectionString:'finisher'}},postgres);
 const args={assignmentId:'8019',instanceId:input.instanceId,grantDigest};
 const result=await ports.verifyCompletion(args);
 assert.deepEqual(result,{...args,status:'verified',visualEvidenceDigest:digest});
 assert.equal(calls.length,2);assert.ok(calls.every(c=>c.connection==='finisher'));
 assert.match(calls[1].query,/join engine_v2\.mike_evidence_recovery_claims/);
 for(const bad of [[],[...rows,...rows],[{...rows[0],state:'claimed'}],[{...rows[0],receipt_key:'wrong'}],
   [{...rows[0],visual_evidence_digest:'bad'}],[{...rows[0],recovery_grant_digest:'c'.repeat(64)}]]){
   rows.splice(0,rows.length,...bad);
   await assert.rejects(ports.verifyCompletion(args));
 }
});
test('read only completion lookup rejects invalid target before touching the database',async()=>{
 const {ports,calls}=fixture();
 await assert.rejects(ports.verifyCompletion({...input,assignmentId:'8020'}),/Invalid completion lookup identity/);
 await assert.rejects(ports.verifyCompletion({...input,instanceId:'wrong'}),/Invalid completion lookup identity/);
 assert.equal(calls.length,0);
});
