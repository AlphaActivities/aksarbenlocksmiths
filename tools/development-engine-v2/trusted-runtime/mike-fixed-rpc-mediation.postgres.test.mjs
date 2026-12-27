// Running only after the existing disposable PG17 role fixture.
// No hosted database credentials or provider binding used.
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import postgres from 'postgres';
import {ports} from '../mike-runtime-identity.review.mjs';
import {makeFixedRpcReview,reviewOperationNames} from '../mike-fixed-rpc-mediation.review.mjs';
import {fixtureConfig,inputs} from '../mike-fixed-rpc-mediation.fixture.mjs';
test('eight fixed operations against five authenticated physical fixture connections',async()=>{
 assert.equal(process.env.MIKE_RUNTIME_IDENTITY_DISPOSABLE,'yes');
 assert.equal(process.env.PGHOST,'localhost');assert.equal(process.env.PGDATABASE,'postgres');assert.equal(process.env.PGUSER,'postgres');assert.equal(process.env.PGPASSWORD,'fixture');
 const psql=sql=>execFileSync('psql',['-X','-Atq','--no-password','-h','localhost','-p','5432','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-c',sql],{encoding:'utf8'}).trim();
 assert.match(psql("SELECT current_setting('server_version_num')"),/^17\d{4}$/);
 const unchanged=()=>{
  assert.equal(psql('SELECT count(*) FROM engine_v2_mike_capacity.reservation'),'0');
  assert.equal(psql('SELECT count(*) FROM engine_v2_mike_capacity.batch'),'0');
  assert.equal(psql('SELECT count(*) FROM engine_v2_mike_pilot_review.debit'),'0');
  assert.equal(psql("SELECT count(*) FROM engine_v2_mike_capacity.state WHERE NOT enabled AND NOT retired AND pin IS NULL AND batch_id IS NULL"),'1');
  assert.equal(psql("SELECT count(*) FROM engine_v2_mike_pilot_review.pilot WHERE NOT enabled AND NOT retired"),'1');
 };
 unchanged();
 const clients=ports.map((p,i)=>postgres({host:'localhost',port:5432,database:'postgres',username:p.login,password:'fixture-only-identity-'+i,max:1,ssl:false,connect_timeout:5,prepare:false}));
 const transports=Object.fromEntries(ports.map((p,i)=>[p.binding,async fn=>clients[i].begin(async tx=>fn(async(sql,params)=>Array.from(await tx.unsafe(sql,params),r=>({...r}))))]));
 try{
  for(const name of reviewOperationNames){
   const m=await makeFixedRpcReview(await fixtureConfig(transports));
   const r=await m[name](inputs[name]);
   assert.equal(r.status,name==='lookup'?'fixture-result':'denied',name+': '+JSON.stringify(r));
   if(name==='lookup')assert.equal(r.result.state,'absent');else assert.equal(r.result,false);
   assert.equal(r.executionAuthorized,false);assert.equal(r.hold,true);
   unchanged();
  }
  // Real catalog regression: fixture DB only, never the shared hosted database.
  psql('GRANT TEMP ON DATABASE postgres TO PUBLIC');
  try{
   const m=await makeFixedRpcReview(await fixtureConfig(transports));
   assert.equal((await m.lookup(inputs.lookup)).status,'uncertain');
  }finally{psql('REVOKE TEMP ON DATABASE postgres FROM PUBLIC')}
  unchanged();
  console.log('PASS: eight parameterized fixed operations, five real logins, no mutation, PUBLIC TEMP regression denied');
 }finally{await Promise.all(clients.map(c=>c.end({timeout:3})))}
});
