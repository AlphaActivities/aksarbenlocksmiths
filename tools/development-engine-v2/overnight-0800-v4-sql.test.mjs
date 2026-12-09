import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';

const source=readFileSync(new URL('./sql/overnight-0800-v4-execution.review.sql',import.meta.url),'utf8');
const activeLease=readFileSync(new URL('./sql/overnight-0800-v4-active-lease.review.sql',import.meta.url),'utf8');
const ownerStatus=readFileSync(new URL('./sql/overnight-0800-v4-owner-status.review.sql',import.meta.url),'utf8');
const digest='78851cb53b64ae7093ffbac11a244028621caea358011f0b9e5f22992485e5b9';
const old='bd0a41001e20133e9f1274b17ccbc6848ab29873';
const approval='a'.repeat(40),candidate='b'.repeat(40),candidateDigest='c'.repeat(64);
const claim='select engine_v2.overnight_0800_v4_claim($1,$2,$3,$4,$5) as result';
const finish='select engine_v2.overnight_0800_v4_finish($1,$2,$3,$4,$5) as result';

async function fixture(t,clock='2026-12-09T04:00:00Z'){
 const db=new PGlite();
 t.after(()=>db.close());
 await db.exec(`CREATE SCHEMA engine_v2;
  CREATE SCHEMA auth; CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
  CREATE ROLE alpha_v2_standing_provisioner; CREATE ROLE alpha_v2_runner;
  GRANT USAGE ON SCHEMA engine_v2 TO alpha_v2_runner;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
   'select nullif(current_setting(''request.jwt.claim.sub'',true),'''')::uuid';
  CREATE TABLE engine_v2.command_center_owners(user_id uuid);
  INSERT INTO engine_v2.command_center_owners VALUES ('11111111-2222-3333-4444-555555555555');
  CREATE FUNCTION engine_v2.overnight_status_summary(text) RETURNS TABLE
  (batch_id text,enabled bool,revision bigint,total_tasks int,queued_tasks int,running_tasks int,
   verified_tasks int,retryable_tasks int,blocked_tasks int,updated_at timestamptz)
   LANGUAGE sql AS 'select $1,false,0::bigint,1,1,0,0,0,0,now()';
  CREATE TABLE engine_v2.overnight_checkpoints(batch_id text,enabled bool,revision bigint,approval_commit text,manifest_digest text);
  INSERT INTO engine_v2.overnight_checkpoints VALUES
  ('0800',false,0,'${old}','940b7695ffa0d1ce3bc83b451035c8a34292b92d38e8889683dbee7309c705d7');
  CREATE TABLE engine_v2.overnight_tasks(batch_id text,task_position int,assignment_id text,status text,attempts int,receipt jsonb);
  INSERT INTO engine_v2.overnight_tasks VALUES ('0800',1,'8018','queued',0,null);`);
 await db.exec(source.replaceAll('clock_timestamp()',`'${clock}'::timestamptz`));
 await db.exec(activeLease.replaceAll('now()',`'${clock}'::timestamptz`));
 await db.exec(ownerStatus);
 return db;
}

test('v4 is empty by default and only the runner may call the guarded operations',async t=>{
 const db=await fixture(t);
 await assert.rejects(db.query(claim,[approval,digest,candidate,candidateDigest,45]),/disabled/);
 await db.query('insert into engine_v2.overnight_0800_v4_execution(approval_commit,grant_id,manifest_digest) values($1,$2,$3)',
  [approval,'mike-overnight-0800-reissue-1',digest]);
 await db.exec('SET ROLE alpha_v2_runner');
 await assert.rejects(db.query('update engine_v2.overnight_0800_v4_execution set enabled=true'),/permission denied/);
 await assert.rejects(db.query(claim,[approval,digest,candidate,candidateDigest,45]),/disabled/);
 await assert.rejects(db.query(finish,[approval,digest,1,'12345678-1234-1234-1234-123456789abc','{}']),/no active lease/);
});

test('one v4 claim binds a permanent completion with no changes to old authorization history',async t=>{
 const db=await fixture(t);
 await db.query('insert into engine_v2.overnight_0800_v4_execution(approval_commit,grant_id,manifest_digest,enabled) values($1,$2,$3,true)',
  [approval,'mike-overnight-0800-reissue-1',digest]);
 await db.exec('SET ROLE alpha_v2_runner');
 assert.equal((await db.query('select engine_v2.overnight_0800_v4_registration() as result')).rows[0].result.approvalCommit,approval);
 const args=[approval,digest,candidate,candidateDigest,45];
 const {lease,revision}=(await db.query(claim,args)).rows[0].result;
 assert.equal(revision,1);
 const checkLease=async(current=lease)=>(await db.query(
  'select engine_v2.overnight_0800_v4_active_lease($1,$2,$3,$4,$5,$6) as result',
  [...args,current])).rows[0].result;
 assert.equal(await checkLease(),true);
 assert.equal(await checkLease('12345678-1234-1234-1234-123456789abc'),false);
 await assert.rejects(db.query(claim,args),/already claimed/);
 const receipt={verified:true,assignmentId:'8018',approvalCommit:approval,manifestDigest:digest,
  candidateSha:candidate,digest:candidateDigest,browserRunId:45,stagingCommit:'d'.repeat(40),
  stagingVersion:'12345678-1234-1234-1234-123456789abc',stagingRunId:46,visualEvidenceDigest:'e'.repeat(64)};
 const complete=proof=>db.query(finish,[approval,digest,revision,lease,JSON.stringify(proof)]);
 await assert.rejects(complete({...receipt,browserRunId:47}),/receipt rejected/);
 await assert.rejects(complete({...receipt,stagingVersion:'85c2897e-33e2-40ca-900c-b820b4cdaa9c'}),/receipt rejected/);
 assert.deepEqual((await complete(receipt)).rows[0].result,receipt);
 await assert.rejects(complete(receipt),/no active lease/);
 assert.equal(await checkLease(),false);
 await db.exec('RESET ROLE');
 assert.deepEqual((await db.query('select revision,lease,receipt from engine_v2.overnight_0800_v4_execution')).rows,
  [{revision:2,lease:null,receipt}]);
 assert.deepEqual((await db.query('select enabled,revision,approval_commit from engine_v2.overnight_checkpoints')).rows,
  [{enabled:false,revision:0,approval_commit:old}]);
 assert.deepEqual((await db.query('select status,attempts,receipt from engine_v2.overnight_tasks')).rows,
  [{status:'queued',attempts:0,receipt:null}]);
 await db.exec("SET ROLE authenticated; SET request.jwt.claim.sub='11111111-2222-3333-4444-555555555555'");
 const status='select public.alpha_v2_overnight_owner_status() as result';
 assert.equal((await db.query(status)).rows[0].result.verified,1);
 await db.exec("SET request.jwt.claim.sub='22222222-3333-4444-5555-666666666666'");
 assert.equal((await db.query(status)).rows[0].result,null);
});

test('v4 is ineligible at its exact window boundary',async t=>{
 const db=await fixture(t,'2026-12-09T18:00:00Z');
 await assert.rejects(db.query(claim,[approval,digest,candidate,candidateDigest,45]),/outside reviewed scope/);
});
