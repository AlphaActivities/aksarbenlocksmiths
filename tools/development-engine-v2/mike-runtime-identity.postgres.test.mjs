// Disposable PostgreSQL 17 CI service ONLY. No actual Alpha Dev connection.
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {ports,reviewIdentityReadback,IDENTITY_SQL} from './mike-runtime-identity.review.mjs';
const guard=()=>{
 assert.equal(process.env.MIKE_RUNTIME_IDENTITY_DISPOSABLE,'yes');
 assert.equal(process.env.PGHOST,'localhost');assert.equal(process.env.PGDATABASE,'postgres');assert.equal(process.env.PGUSER,'postgres');assert.equal(process.env.PGPASSWORD,'fixture');
};
const pw=i=>'fixture-only-identity-'+i;
const psql=(sql,i,password)=>{guard();return execFileSync('psql',['-X','-Atq','--no-password','-h','localhost','-p','5432','-d','postgres','-U',i===undefined?'postgres':ports[i].login,'-v','ON_ERROR_STOP=1','-c',sql],{encoding:'utf8',env:{...process.env,PGPASSWORD:password??(i===undefined?'fixture':pw(i))},stdio:['ignore','pipe','pipe']}).trim()};
const cmds=[
 "SELECT engine_v2_mike_capacity.publish_batch(repeat('a',64),repeat('b',64),clock_timestamp(),clock_timestamp()+interval '1 second',date_trunc('day',clock_timestamp()),'{}'::jsonb)",
 "SELECT engine_v2_mike_capacity.lookup('mike-'||repeat('a',64))",
 "SELECT engine_v2_mike_capacity.settle('mike-'||repeat('a',64),repeat('b',64))",
 "SELECT engine_v2_mike_pilot_review.debit_once(repeat('a',64),repeat('b',64),1,repeat('c',64))",
 "SELECT engine_v2_mike_pilot_review.attest_terminal(repeat('a',64),1,repeat('c',64),'failure',repeat('d',64),clock_timestamp(),NULL,NULL,NULL)"
];
const tx=(i,sql)=>psql('BEGIN; SET LOCAL ROLE '+ports[i].effective+'; '+sql+'; COMMIT;',i);
const read=i=>{const value=JSON.parse(tx(i,IDENTITY_SQL));return {...value,binding:ports[i].binding}};
const denies=f=>assert.throws(f,/Command failed/);
test('real passwords and transaction-local least-privilege roles on disposable Postgres 17',()=>{
 guard();
 assert.match(psql("SELECT current_setting('server_version_num')"),/^17\d{4}$/);
 assert.equal(psql("SELECT count(*) FROM engine_v2_mike_capacity.state WHERE NOT enabled AND NOT retired AND pin IS NULL AND batch_id IS NULL"),'1');
 assert.equal(psql("SELECT count(*) FROM engine_v2_mike_pilot_review.pilot WHERE NOT enabled AND NOT retired"),'1');
 // Synthetic fixture credentials, never live credential material.
 for(const [i,r] of ports.entries()) {
  psql("CREATE ROLE "+r.login+" LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 1 PASSWORD '"+pw(i)+"'; GRANT "+r.effective+" TO "+r.login+" WITH INHERIT FALSE, SET TRUE, ADMIN FALSE");
 }
 for(const [i,r] of ports.entries()){
  denies(()=>psql('SELECT 1',i,'deliberately-wrong-fixture-password'));
  assert.equal(psql('SELECT session_user||\'|\'||current_user',i),r.login+'|'+r.login);
  assert.equal(psql('BEGIN; SET LOCAL ROLE '+r.effective+'; SELECT session_user||\'|\'||current_user; COMMIT; SELECT current_user',i),r.login+'|'+r.effective+'\n'+r.login);
  const observed=reviewIdentityReadback(read(i));assert.equal(observed.catalogMatches,false);assert.match(observed.reason,/TEMP/);
  // Actual inherited PUBLIC TEMP permission is not just a catalog theoretical issue.
  assert.doesNotThrow(()=>tx(i,'CREATE TEMP TABLE fixture_temporary(n integer)'));
  denies(()=>psql(cmds[i],i)); // NOINHERIT: SQL before SET LOCAL ROLE is denied
  for(const t of [...ports.filter(x=>x!==r).map(x=>x.effective),'mike_capacity_owner_review','mike_pilot_owner_review','postgres']){
   denies(()=>psql('SET ROLE '+t,i));
  }
  denies(()=>psql('SET SESSION AUTHORIZATION postgres',i));
  denies(()=>tx(i,'SELECT * FROM '+r.schema+'.'+(i<3?'state':'pilot')));
  for(let j=0;j<ports.length;j++)if(j!==i)denies(()=>tx(i,cmds[j]));
  // Actual dormant role-specific RPC calls remain nonmutating.
  const v=tx(i,cmds[i]); if(i===1)assert.equal(JSON.parse(v).state,'absent');else assert.equal(v,'f');
 }
 // Disposable database only: demonstrates why a per-role REVOKE cannot
 // override PUBLIC. Never run this on shared Alpha Dev: it affects every role.
 psql('REVOKE TEMP ON DATABASE postgres FROM PUBLIC');
 for(const [i] of ports.entries()){
  const proof=reviewIdentityReadback(read(i));
  assert.equal(proof.catalogMatches,true,JSON.stringify({i,reason:proof.reason,readback:read(i)}));
  assert.equal(proof.liveConnectionVerified,false);assert.equal(proof.executionAuthorized,false);
  denies(()=>tx(i,'CREATE TEMP TABLE fixture_temporary(n integer)'));
  // Even this narrower ACL is not hard SQL resource enforcement.
  assert.equal(tx(i,"SET LOCAL statement_timeout='0'; SHOW statement_timeout"),'0');
 }
 assert.equal(psql('SELECT count(*) FROM engine_v2_mike_capacity.reservation'),'0');
 assert.equal(psql('SELECT count(*) FROM engine_v2_mike_capacity.batch'),'0');
 assert.equal(psql('SELECT count(*) FROM engine_v2_mike_pilot_review.debit'),'0');
 // Review bootstrap intentionally has no live-only installation receipt.
 assert.equal(psql("SELECT count(*) FROM engine_v2_mike_capacity.state WHERE NOT enabled AND NOT retired AND pin IS NULL AND batch_id IS NULL"),'1');
 assert.equal(psql("SELECT to_regclass('engine_v2_mike_capacity.installation_receipt') IS NULL"),'t');
 console.log('PASS: five real authenticated fixture connections, cross-role denial, login isolation, TEMP grant detection, no ledger mutation. Hard SQL resource cap remains unproven.');
});
