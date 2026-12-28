// Run last, exclusively on disposable localhost PG17. Tests real restricted
// debit_once/reserve functions; the grants, telemetry and budgets are fixtures.
// No external effects; finding a debit/reservation never authorizes dispatch.
import test from 'node:test';
import assert from 'node:assert/strict';
import postgres from 'postgres';
import {makeActualLedgerAudit,makeActualLedgerObserver} from '../mike-real-ledger-observation.review.mjs';
import {ports} from '../mike-runtime-identity.review.mjs';
const h=c=>c.repeat(64);
const P='engine_v2_mike_pilot_review', C='engine_v2_mike_capacity';
const obsLogin='mike_real_ledger_observer_fixture';
const D='SELECT '+P+'.debit_once($1::text,$2::text,$3::int,$4::text) AS ok';
const R='SELECT '+C+'.reserve($1::text,$2::text::jsonb) AS ok';
const OD='SELECT '+P+'.observe_fixture_debit($1::text,$2::text,$3::int,$4::text,$5::text::bigint[]) AS evidence';
const OR='SELECT '+C+'.observe_fixture_reservation($1::text,$2::text::jsonb,$3::text,$4::text) AS evidence';
const debit=[h('a'),h('b'),1,h('c')], budget=[1,2,3,4,1000,6,7];
const estimate={databaseBytes:1,storageBytes:1,requests:1,workflowSteps:1,browserMs:1};
const reserve=['mike-'+h('a'),JSON.stringify(estimate)], batch=h('b'),pin=h('c');
const actor=async(db,role,q,args)=>db.begin(async tx=>{await tx.unsafe('SET LOCAL ROLE '+role);return (await tx.unsafe(q,args))[0].ok});
test('real ledger commit survives missing response; exact observer can never advance assignment',async()=>{
 for(const [k,v] of Object.entries({MIKE_RUNTIME_IDENTITY_DISPOSABLE:'yes',PGHOST:'localhost',PGDATABASE:'postgres',PGUSER:'postgres',PGPASSWORD:'fixture'}))assert.equal(process.env[k],v);
 const conn=(username,password)=>postgres({host:'localhost',port:5432,database:'postgres',username,password,max:1,ssl:false,prepare:false,connect_timeout:5});
 const admin=conn('postgres','fixture'),debitActor=conn(ports[3].login,'fixture-only-identity-3'),reserveActor=conn(ports[1].login,'fixture-only-identity-1');
 let observer=conn(obsLogin,'disposable-ledger-observer-only');
 const read=(q,args)=>observer.begin('read only',async tx=>{
  const id=(await tx.unsafe("SELECT session_user AS s,current_user AS c,current_setting('transaction_read_only') AS ro"))[0];
  assert.deepEqual({...id},{s:obsLogin,c:obsLogin,ro:'on'});
  return (await tx.unsafe(q,args))[0].evidence;
 });
 const dargs=[...debit,'{'+budget.join(',')+'}'],rargs=[...reserve,batch,pin];
 const count=async()=>{const [x]=await admin.unsafe('SELECT (SELECT count(*)::int FROM '+P+'.debit) AS d,(SELECT count(*)::int FROM '+C+'.reservation) AS r');return [x.d,x.r]};
 try{
  assert.match((await admin.unsafe("SELECT current_setting('server_version_num') AS v"))[0].v,/^17\d{4}$/);
  assert.deepEqual(await count(),[0,0]);
  assert.equal(await actor(debitActor,ports[3].effective,D,debit),false);
  assert.equal(await actor(reserveActor,ports[1].effective,R,reserve),false);
  assert.equal(await read(OD,dargs),null);assert.equal(await read(OR,rargs),null);
  // Fixture preparation only, no live grants or quota proof.
  await admin.unsafe("INSERT INTO "+P+".operation VALUES (1,'fixture_debit',$1,$2::text::bigint[]),(2,'fixture_next',$3,$2::text::bigint[])",[debit[3],'{'+budget.join(',')+'}',h('d')]);
  await admin.unsafe("UPDATE "+P+".pilot SET enabled=true,grant_digest=$1,manifest_digest=$2,scope_digest=$3,risk_digest=$4,enforcement_digest=$5,expires_at=clock_timestamp()+interval '5 minutes',budget=ARRAY[10,10,10,10,2000,20,20]::bigint[]",[debit[0],debit[1],h('1'),h('2'),h('3')]);
  await admin.begin(async tx=>{
   await tx.unsafe("INSERT INTO "+C+".batch VALUES($1,$2,clock_timestamp(),clock_timestamp()+interval '55 seconds',date_trunc('day',clock_timestamp(),'UTC'),'{\"databaseBytes\":0,\"storageBytes\":0,\"requests\":0,\"workflowSteps\":0,\"browserMs\":0}'::jsonb)",[batch,pin]);
   await tx.unsafe('UPDATE '+C+'.state SET pin=$1,batch_id=$2,enabled=true',[pin,batch]);
  });
  // Both actual RPCs perform a write, but a rollback must remove it and a
  // separate observer must not see the uncommitted data.
  for(const [db,role,q,args,oq,oa] of [[debitActor,ports[3].effective,D,debit,OD,dargs],[reserveActor,ports[1].effective,R,reserve,OR,rargs]]){
   await assert.rejects(db.begin(async tx=>{await tx.unsafe('SET LOCAL ROLE '+role);assert.equal((await tx.unsafe(q,args))[0].ok,true,role);assert.equal(await read(oq,oa),null);throw Error('fixture rollback')}),/fixture rollback/);
   assert.deepEqual(await count(),[0,0]);assert.equal(await read(oq,oa),null);
  }
  // Each effect commits before the simulated caller loses its result.
  for(const [db,role,q,args] of [[debitActor,ports[3].effective,D,debit],[reserveActor,ports[1].effective,R,reserve]]){
   await assert.rejects(actor(db,role,q,args).then(ok=>{assert.equal(ok,true);throw Error('fixture lost ack')}),/fixture lost ack/);
  }
  await observer.end({timeout:3});observer=conn(obsLogin,'disposable-ledger-observer-only');
  assert.deepEqual(await count(),[1,1]);
  // Independent source, not a reconstructed caller claim or success flag.
  assert.deepEqual(await read(OD,dargs),{grantDigest:debit[0],manifestDigest:debit[1],operationDigest:debit[3],slot:1,budget,requestId:'mike-pilot-'+debit[0]+'-1',outcome:null,terminalDigest:null});
  assert.deepEqual(await read(OR,rargs),{requestId:reserve[0],estimate,batchId:batch,pin,state:'held',terminalDigest:null});
  const key=await crypto.subtle.generateKey('Ed25519',true,['sign','verify']);
  const cfg={mode:'disposable-fixture-only',publicKeyHex:Buffer.from(await crypto.subtle.exportKey('raw',key.publicKey)).toString('hex')};
  const collect=await makeActualLedgerObserver({...cfg,readOnlyTransaction:(q,a)=>observer.begin('read only',async tx=>Array.from(await tx.unsafe(q,a),r=>({...r}))),sign:async b=>Buffer.from(await crypto.subtle.sign('Ed25519',key.privateKey,b)).toString('hex')});
  const audit=await makeActualLedgerAudit(cfg),context={scope:'mike:8019:disposable',releaseDigest:h('1'),proofDigest:h('2')};
  for(const t of [{...context,kind:'debit',grantDigest:debit[0],manifestDigest:debit[1],slot:1,operationDigest:debit[3],budget},{...context,kind:'reservation',requestId:reserve[0],estimate,batchId:batch,pin}]){
   const e=await collect(t);assert.ok(e);const v=await audit(t,e);
   assert.equal(v.status,t.kind==='debit'?'persistent-debit-observed':'persistent-reservation-observed');
   assert.equal(v.hold,true);assert.equal(v.advanceAuthorized,false);assert.equal(v.terminalProof,false);
   assert.equal((await audit({...t,proofDigest:h('0')},e)).status,'unresolved');
  }
  assert.equal(await read(OD,[h('0'),...dargs.slice(1)]),null);
  assert.equal(await read(OD,[...debit,'{1,2,3,4,999,6,7}']),null);
  assert.equal(await read(OR,[reserve[0],reserve[1],batch,h('0')]),null);
  assert.equal(await read(OR,[reserve[0],JSON.stringify({...estimate,browserMs:2}),batch,pin]),null);
  // A debit exists, but it proves no external side effect or closure. No
  // retry, no next slot, no release; strict reservation similarly held.
  assert.equal(await actor(debitActor,ports[3].effective,D,debit),false);
  assert.equal(await actor(debitActor,ports[3].effective,D,[debit[0],debit[1],2,h('d')]),false);
  assert.equal(await actor(reserveActor,ports[1].effective,R,reserve),false);
  for(const [q,args] of [[D,debit],[R,reserve],['SELECT * FROM '+P+'.debit',[]],['SELECT * FROM '+C+'.reservation',[]],['SET ROLE '+ports[3].effective,[]]])await assert.rejects(observer.unsafe(q,args),{code:'42501'});
  await assert.rejects(debitActor.begin(async tx=>{await tx.unsafe('SET LOCAL ROLE '+ports[3].effective);await tx.unsafe(OD,dargs)}),{code:'42501'});
  await assert.rejects(reserveActor.begin(async tx=>{await tx.unsafe('SET LOCAL ROLE '+ports[1].effective);await tx.unsafe(OR,rargs)}),{code:'42501'});
  assert.equal(await observer.begin('read write',async tx=>(await tx.unsafe(OD,dargs))[0].evidence),null);
  assert.deepEqual(await count(),[1,1]);
  console.log('PASS: actual seven-dimensional debit and strict reservation survived missing ACK, exact independent readback, rollback invisibility, replay/next-slot denied, no observer mutation access; both holds retained.');
 }finally{await Promise.all([admin,debitActor,reserveActor,observer].map(db=>db.end({timeout:3})))}
});
