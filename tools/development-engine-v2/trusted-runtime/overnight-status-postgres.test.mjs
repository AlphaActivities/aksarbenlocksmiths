import test from 'node:test';
import assert from 'node:assert/strict';
import {makeOvernightStatusPostgres} from './overnight-status-postgres.mjs';
const env={ALPHA_V2_QUEUE:{connectionString:'postgres://isolated.example/readonly'}};
function fixture(){
 const calls=[],row={batch_id:'0800',revision:1,enabled:false,total_tasks:0,
  queued_tasks:0,running_tasks:0,verified_tasks:0,retryable_tasks:0,
  blocked_tasks:0,updated_at:'2026-12-07T00:00:00Z'};
 const postgresFactory=(connection,options)=>{
  assert.equal(connection,env.ALPHA_V2_QUEUE.connectionString);
  assert.equal(options.prepare,false);assert.equal(options.max,1);
  const sql=async(strings,...values)=>{
   calls.push({sql:strings.join('?'),values});return [row];
  };
  sql.end=async()=>calls.push({closed:true});
  return sql;
 };
 return {calls,row,postgresFactory};
}
test('private status uses parameterized read only SQL and closes connection',async()=>{
 const f=fixture(),p=makeOvernightStatusPostgres({env,postgresFactory:f.postgresFactory});
 assert.deepEqual(await p.readStatusSummary('0800'),[f.row]);
 assert.match(f.calls[0].sql,/select \* from engine_v2\.overnight_status_summary/);
 assert.deepEqual(f.calls[0].values,['0800']);
 assert.equal(f.calls[1].closed,true);
});
test('reject Batch 002 and invalid ids before touching private database',async()=>{
 const f=fixture(),p=makeOvernightStatusPostgres({env,postgresFactory:f.postgresFactory});
 for(const id of ['002','../../0800','0800;delete',null,'1234567'])
  await assert.rejects(p.readStatusSummary(id),/scope rejected/);
 assert.equal(f.calls.length,0);
});
test('absent protected binding fails without leaking its credentials',()=>{
 const f=fixture();
 assert.throws(()=>makeOvernightStatusPostgres({env:{},postgresFactory:f.postgresFactory}),/binding missing/);
});
test('ambiguous status query cannot be returned to owner',async()=>{
 const f=fixture(),p=makeOvernightStatusPostgres({env,
  postgresFactory:()=>{
   const sql=async()=>[f.row,f.row];
   sql.end=async()=>f.calls.push({closed:true});
   return sql;
  }});
 await assert.rejects(p.readStatusSummary('0800'),/query ambiguous/);
 assert.equal(f.calls[0].closed,true);
});

test('PostgreSQL bigint revision is normalized only when safely representable',async()=>{
 for(const [raw,expected] of [['42',42],['0',0],['9007199254740992','9007199254740992'],['1.5','1.5'],['-1','-1']]){
  const f=fixture();const sql=async()=>[{...f.row,revision:raw}];
  sql.end=async()=>f.calls.push({closed:true});
  const p=makeOvernightStatusPostgres({env,postgresFactory:()=>sql});
  const rows=await p.readStatusSummary('0800');
  assert.equal(rows[0].revision,expected);
  assert.equal(f.calls.at(-1).closed,true);
 }
});
