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

test('read only completion lookup verifies scoped RPC through finisher connection',async()=>{
 const expected={status:'verified',assignmentId:'8019',instanceId:input.instanceId,
  grantDigest,visualEvidenceDigest:digest};
 const rows=[{result:expected}];
 const calls=[];const postgres=connection=>{
  const sql=async(strings,...values)=>{
   calls.push({connection,query:strings.join('?'),values});
   if(strings.join('').includes('current_user')) return [{
    login:'alpha_v2_mike_finisher_hd',can_register:false,can_finish:true,can_mutate_tables:false
   }];
   return rows;
  };sql.end=async()=>{};return sql;
 };
 const ports=makeMikeRecoveryDatabasePorts({
  MIKE_EVIDENCE_REGISTRAR_DB:{connectionString:'registrar'},
  MIKE_EVIDENCE_FINISHER_DB:{connectionString:'finisher'}},postgres);
 const args={assignmentId:'8019',instanceId:input.instanceId,grantDigest};
 assert.deepEqual(await ports.verifyCompletion(args),expected);
 assert.equal(calls.length,2);
 assert.ok(calls.every(c=>c.connection==='finisher'));
 assert.match(calls[1].query,/command_center_read_mike_recovery_completion/);
 assert.doesNotMatch(calls[1].query,/join engine_v2\\.mike_evidence_recovery_claims/);
 const invalid=[[],[{result:null}],[{result:expected},{result:expected}],
  [{result:{...expected,status:'pending'}}],
  [{result:{...expected,assignmentId:'8020'}}],
  [{result:{...expected,instanceId:'wrong'}}],
  [{result:{...expected,grantDigest:'c'.repeat(64)}}],
  [{result:{...expected,visualEvidenceDigest:'malformed'}}]];
 for(const testRows of invalid){
  rows.splice(0,rows.length,...testRows);
  await assert.rejects(ports.verifyCompletion(args));
 }
});
test('read only completion lookup rejects invalid target before touching the database',async()=>{
 const {ports,calls}=fixture();
 await assert.rejects(ports.verifyCompletion({...input,assignmentId:'8020'}),/Invalid completion lookup identity/);
 await assert.rejects(ports.verifyCompletion({...input,instanceId:'wrong'}),/Invalid completion lookup identity/);
 assert.equal(calls.length,0);
});

test('private original registration lookup uses only restricted registrar RPC',async()=>{
 const originalManifest='82c04237483c2e89478310e3517e2cfc4ab3d7c7e4bf38b46b5d1c802251c43c';
 const good={assignment_id:'8019',manifest_digest:originalManifest,
  instance_id:'alpha-v2-8019-'+originalManifest,
  signer_commit:'e944d70f9fdf835989c062e1c8df6a97dc15fe15'};
 const rows=[{result:good}],calls=[];
 const postgres=connection=>{
  const sql=async(strings,...values)=>{
   const query=strings.join('?');
   calls.push({connection,query,values});
   if(query.includes('current_user'))return [{
     login:connection==='registrar'?'alpha_v2_mike_registrar_hd':'alpha_v2_mike_finisher_hd',
     can_register:connection==='registrar',can_finish:connection==='finisher',can_mutate_tables:false
   }];
   return rows;
  };sql.end=async()=>{};return sql;
 };
 const ports=makeMikeRecoveryDatabasePorts({
  MIKE_EVIDENCE_REGISTRAR_DB:{connectionString:'registrar'},
  MIKE_EVIDENCE_FINISHER_DB:{connectionString:'finisher'}},postgres);
 const result=await ports.readOriginal('8019');
 assert.deepEqual(result,good);
 assert.ok(Object.isFrozen(result));
 assert.equal(calls.length,2);
 assert.ok(calls.every(c=>c.connection==='registrar'));
 assert.match(calls[1].query,/command_center_read_mike_original/);
 assert.doesNotMatch(calls[1].query,/FROM engine_v2\\.command_center_8019_execution/i);
 for(const rowset of [[],[{result:null}], [{result:{...good,signer_commit:'a'.repeat(40)}}],
   [{result:{...good,instance_id:'wrong'}}], [{result:good},{result:good}]]){
  rows.splice(0,rows.length,...rowset);
  await assert.rejects(ports.readOriginal('8019'));
 }
 const previousCalls=calls.length;
 await assert.rejects(ports.readOriginal('8020'),/Invalid original registration identity/);
 assert.equal(calls.length,previousCalls);
});
