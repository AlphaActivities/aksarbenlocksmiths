import test from 'node:test';
import assert from 'node:assert/strict';
import { withOriginalExecutionLock } from './mike-evidence-recovery-lock-review.mjs';
const identity = {assignmentId:'8019',instanceId:'original',manifestDigest:'digest'};
function fixture({missing=false,completed=false,claimed=false,commitFails=false}={}) {
 const calls=[];
 return {calls,client:{async query(sql,params){
 calls.push({sql,params});
 if(sql.startsWith('SELECT assignment_id FROM engine_v2.command_center_8019_execution')) return {rowCount:missing?0:1};
 if(sql.includes('command_center_8019_completion')) return {rowCount:completed?1:0};
 if(sql.includes('mike_evidence_recovery_claims')) return {rowCount:claimed?1:0};
 if(sql==='COMMIT' && commitFails) throw Error('uncertain commit');
 return {rowCount:0};
 }}};
}
test('locks original before checking completion and claim, then commits',async()=>{
 const {client,calls}=fixture();
 assert.equal(await withOriginalExecutionLock(client,identity,async c=>{assert.equal(c,client);return 'ok'}),'ok');
 assert.match(calls[1].sql,/FOR UPDATE/);
 assert.deepEqual(calls[1].params,['8019','original','digest']);
 assert.match(calls[2].sql,/completion/);
 assert.match(calls[3].sql,/recovery_claims/);
 assert.equal(calls.at(-1).sql,'COMMIT');
});
for(const flag of ['missing','completed','claimed']){
 test('rejects '+flag+' without invoking operation',async()=>{
 const {client,calls}=fixture({[flag]:true});
 await assert.rejects(withOriginalExecutionLock(client,identity,async()=>assert.fail('operation invoked')));
 assert.equal(calls.at(-1).sql,'ROLLBACK');
 });
}
test('invalid assignment never opens transaction',async()=>{
 const {client,calls}=fixture();
 await assert.rejects(withOriginalExecutionLock(client,{...identity,assignmentId:'8020'},async()=>{}));
 assert.equal(calls.length,0);
});
test('operation failure rolls back',async()=>{
 const {client,calls}=fixture();
 await assert.rejects(withOriginalExecutionLock(client,identity,async()=>{throw Error('operation failed')}),/operation failed/);
 assert.equal(calls.at(-1).sql,'ROLLBACK');
});
test('uncertain commit is not reported as success',async()=>{
 const {client,calls}=fixture({commitFails:true});
 await assert.rejects(withOriginalExecutionLock(client,identity,async()=>42),/uncertain commit/);
 assert.equal(calls.at(-1).sql,'ROLLBACK');
});
