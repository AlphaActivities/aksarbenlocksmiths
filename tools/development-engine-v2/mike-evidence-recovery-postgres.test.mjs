import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { withOriginalExecutionLock } from './mike-evidence-recovery-lock-review.mjs';
const url = process.env.RECOVERY_TEST_DATABASE;
test('competing transactions serialize and reject duplicate effects', {skip: !url, timeout: 30000}, async () => {
  assert.equal(url, 'postgresql://postgres:disposable_test_only@127.0.0.1:5432/recovery_test');
  const {Client} = createRequire(import.meta.url)('pg');
  const a = new Client({connectionString:url});
  const b = new Client({connectionString:url});
  await a.connect();
  await b.connect();
  const id = {assignmentId:'8019',instanceId:'original',manifestDigest:'digest'};
  try {
    await a.query('CREATE SCHEMA engine_v2');
    await a.query('CREATE TABLE engine_v2.command_center_8019_execution (assignment_id text PRIMARY KEY, instance_id text, manifest_digest text)');
    await a.query('CREATE TABLE engine_v2.command_center_8019_completion (assignment_id text PRIMARY KEY)');
    await a.query('CREATE TABLE engine_v2.mike_evidence_recovery_claims (assignment_id text PRIMARY KEY, replacement_instance_id text, state text)');
    await a.query("INSERT INTO engine_v2.command_center_8019_execution VALUES ('8019','original','digest')");
    await b.query("SET lock_timeout = '5s'");
    for (const winner of ['completion','recovery']) {
      await a.query('TRUNCATE engine_v2.command_center_8019_completion, engine_v2.mike_evidence_recovery_claims');
      let release, entered;
      const gate = new Promise(r=>release=r);
      const ready = new Promise(r=>entered=r);
      const first = withOriginalExecutionLock(a,id,async c=>{
        if(winner==='completion') await c.query("INSERT INTO engine_v2.command_center_8019_completion VALUES ('8019')");
        else await c.query("INSERT INTO engine_v2.mike_evidence_recovery_claims VALUES ('8019','replacement','claimed')");
        entered();
        await gate;
      });
      await Promise.race([ready,first]);
      let invoked=false;
      const second = withOriginalExecutionLock(b,id,async()=>{invoked=true});
      const rejected = assert.rejects(second,/reconciliation required/);
      try {
        const pid = (await a.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
        let blocked=false;
        for(let i=0;i<100;i++){
          const r=await a.query('SELECT EXISTS (SELECT 1 FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid))) AS blocked',[pid]);
          if(r.rows[0].blocked){blocked=true;break;}
          await new Promise(r=>setTimeout(r,20));
        }
        assert.equal(blocked,true);
      } finally {release(); await Promise.all([first,rejected]);}
      assert.equal(invoked,false);
    }
  } finally {await Promise.all([a.end(),b.end()]);}
});
