// Disposable localhost PostgreSQL17 only; must follow the existing five-role fixture.
import {makeReconciler,observationSql} from '../mike-reconcile.review.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import postgres from 'postgres';
import {ports,IDENTITY_SQL} from '../mike-runtime-identity.review.mjs';
import {makePersistentRpcAuthority,reviewPlanDigest} from '../mike-persistent-rpc-proof.review.mjs';
import {reviewFixturePlan,fixtureAuthority} from '../mike-persistent-rpc-proof.fixture.mjs';
import {inputs,hex} from '../mike-fixed-rpc-mediation.fixture.mjs';
const S='engine_v2_mike_rpc_replay_fixture';
test('real authenticated PostgreSQL replay arbitration, same-transaction RPC and restart hold',async()=>{
 assert.equal(process.env.MIKE_RUNTIME_IDENTITY_DISPOSABLE,'yes');
 assert.equal(process.env.PGHOST,'localhost');assert.equal(process.env.PGDATABASE,'postgres');assert.equal(process.env.PGUSER,'postgres');assert.equal(process.env.PGPASSWORD,'fixture');
 const conn=(username,password,max=1)=>postgres({host:'localhost',port:5432,database:'postgres',username,password,max,ssl:false,prepare:false,connect_timeout:5});
 const admin=conn('postgres','fixture'),issuerA=conn('mike_rpc_fixture_issuer','disposable-rpc-issuer-only'),issuerB=conn('mike_rpc_fixture_issuer','disposable-rpc-issuer-only'),finisher=conn('mike_rpc_fixture_finisher','disposable-rpc-finisher-only');
 const clients=ports.map((p,i)=>conn(p.login,'fixture-only-identity-'+i));
 const claimSql='SELECT '+S+'.claim_rpc($1::text,$2::text,$3::text,$4::text,$5::integer,$6::text,$7::text,$8::text,$9::text,$10::text,$11::text) AS ok';
 const finishSql='SELECT '+S+'.finish_rpc($1::text,$2::text,$3::text,$4::text,$5::integer,$6::text,$7::text,$8::text,$9::text,$10::text) AS ok';
 const claimArgs=r=>[r.scope,r.grantDigest,r.manifestDigest,r.releaseDigest,r.slot,r.operation,r.argsDigest,r.catalogDigest,r.nonce,r.challengeDigest,r.proofDigest];
 const finishArgs=r=>[r.scope,r.grantDigest,r.manifestDigest,r.releaseDigest,r.slot,r.nonce,r.challengeDigest,r.proofDigest,r.resultDigest,r.receiptDigest];
 const observer=conn('mike_rpc_fixture_observer','fixture-observation-only');
 const saveSql=finishSql.replace('finish_rpc','finish_archived').replace('$10::text)','$10::text,$11::text)');
 const readSql=observationSql.replace('observe_attempt','read_archived');
 const canonical=x=>JSON.stringify(x,(_k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
 let archived,loseAck=false,rollbackProved=false;
 let raceCount=0,actualRpc=0;
 const store={
  async claim(r){
   // Both callers have real separate authenticated database connections.
   // Only one identical claim may win while both race for the same scope.
   const out=await Promise.all([issuerA,issuerB].map(async db=>(await db.unsafe(claimSql,claimArgs(r)))[0].ok));
   if(out.some(Boolean)){assert.equal(out.filter(Boolean).length,1);raceCount++}
   return out.filter(Boolean).length===1;
  },
  async finish(r){
   const body=canonical(archived);
   await assert.rejects(finisher.unsafe(finishSql,finishArgs(r)),{code:'42501'});
   await assert.rejects(finisher.unsafe(saveSql,[...finishArgs(r),body+' ']),{code:'23514'});
   assert.equal((await admin.unsafe('SELECT state FROM '+S+'.run_scope'))[0].state,'held');
   rollbackProved=true;
   const ok=(await finisher.unsafe(saveSql,[...finishArgs(r),body]))[0].ok;
   if(loseAck && ok)throw Error('fixture dropped acknowledgement after committed finish');
   return ok;
  }
 };
 const transports=Object.fromEntries(ports.map((p,i)=>[p.binding,async fn=>clients[i].begin(async tx=>fn(async(sql,params)=>{
  if(sql.includes(' AS result'))actualRpc++;
  return Array.from(await tx.unsafe(sql,params),r=>({...r}));
 }))]));
 try{
  assert.match((await admin.unsafe("SELECT current_setting('server_version_num') AS v"))[0].v,/^17\d{4}$/);
  await assert.rejects(issuerA.unsafe('SELECT * FROM '+S+'.run_scope'));
  await assert.rejects(finisher.unsafe('DELETE FROM '+S+'.attempt'));
  await assert.rejects(issuerA.unsafe('SET ROLE mike_rpc_fixture_finisher'));
  await assert.rejects(finisher.unsafe('SET ROLE mike_rpc_fixture_owner'));
  const identity=await clients[1].begin(async tx=>{
   await tx.unsafe('SET LOCAL ROLE '+ports[1].effective);
   return (await tx.unsafe(IDENTITY_SQL))[0].jsonb_build_object;
  });
  const plan=await reviewFixturePlan(identity),manifest=await reviewPlanDigest(plan);
  await admin.begin(async tx=>{
   await tx.unsafe('INSERT INTO '+S+'.run_scope(scope,grant_digest,manifest_digest,release_digest,total_slots) VALUES($1,$2,$3,$4,$5)',[plan.scope,plan.grantDigest,manifest,plan.releaseDigest,plan.steps.length]);
   for(const [i,s] of plan.steps.entries())await tx.unsafe('INSERT INTO '+S+'.slot_plan(scope,slot,operation,args_digest,catalog_digest,result_digest) VALUES($1,$2,$3,$4,$5,$6)',[plan.scope,i+1,s.operation,s.argsDigest,s.catalogDigest,s.resultDigest]);
  });
  const f=await fixtureAuthority(plan,store,transports),w=await f.wrapper({observeCommit:async record=>{archived=await f.observeCommit(record);return archived}});
  const readOnlyTransaction=(sql,args)=>observer.begin('read only',async tx=>Array.from(await tx.unsafe(sql,args),r=>({...r})));
  const audit=await makeReconciler({...f.cfg,readOnlyTransaction});
  await assert.rejects(observer.unsafe('SELECT * FROM '+S+'.attempt'),{code:'42501'});
  await assert.rejects(observer.unsafe('SET ROLE mike_rpc_fixture_finisher'),{code:'42501'});
  await assert.rejects(observer.unsafe('SET ROLE mike_rpc_fixture_issuer'),{code:'42501'});
  assert.equal((await w.run(2,inputs.reserve)).status,'held'); // not next
  assert.equal(actualRpc,0);
  loseAck=true;
  assert.equal((await w.run(1,inputs.lookup)).status,'held');
  loseAck=false;
  const {resultDigest,...ticket}=archived.payload;
  assert.equal(rollbackProved,true);
  archived=undefined;
  const fetchReceipt=async t=>JSON.parse((await readOnlyTransaction(readSql,[t.grantDigest,t.manifestDigest,t.releaseDigest,t.slot,t.nonce,t.challengeDigest,t.proofDigest]))[0].observation);
  assert.equal(await fetchReceipt({...ticket,nonce:hex(0)}),null);
  for(const db of [issuerA,issuerB,observer,finisher])await assert.rejects(db.unsafe('SELECT * FROM '+S+'.receipt_archive'),{code:'42501'});
  assert.equal((await audit(ticket,await fetchReceipt(ticket))).status,'historical-receipt-matched');
  assert.equal((await audit({...ticket,nonce:hex(0)},await fetchReceipt(ticket))).status,'unresolved');
  await assert.rejects(issuerA.unsafe(observationSql,Object.values(ticket).slice(1)),{code:'42501'});
  await assert.rejects(finisher.unsafe(observationSql,Object.values(ticket).slice(1)),{code:'42501'});
  assert.equal((await w.run(1,inputs.lookup)).status,'held');
  assert.equal(actualRpc,1);assert.equal(raceCount,1);
  assert.equal((await admin.unsafe('SELECT state,next_slot FROM '+S+'.run_scope'))[0].state,'ready');
  assert.equal((await admin.unsafe('SELECT state,next_slot FROM '+S+'.run_scope'))[0].next_slot,2);
  assert.equal((await w.run(2,inputs.reserve)).status,'held'); // real dormant reserve denies
  assert.equal(actualRpc,2);assert.equal(raceCount,2);
  const restarted=await makePersistentRpcAuthority(f.cfg),newWorker=await f.wrapper({authority:restarted});
  assert.equal((await newWorker.run(2,inputs.reserve)).status,'held');assert.equal(actualRpc,2);
  const a=await admin.unsafe('SELECT slot,nonce,challenge_digest,proof_digest,receipt_digest FROM '+S+'.attempt ORDER BY slot');
  assert.equal(a.length,2);assert.ok(a[0].receipt_digest);assert.equal(a[1].receipt_digest,null);
  const c=a[1],r={...f.base,slot:2,nonce:c.nonce,challengeDigest:c.challenge_digest,proofDigest:c.proof_digest,resultDigest:plan.steps[1].resultDigest,receiptDigest:hex(3)};
  const prior=await makeReconciler({...f.cfg,readOnlyTransaction});
  const unresolved={...f.base,slot:2,nonce:c.nonce,challengeDigest:c.challenge_digest,proofDigest:c.proof_digest};
  assert.equal((await prior(unresolved,null)).status,'claim-held');
  assert.equal((await prior({...unresolved,nonce:hex(0)},null)).status,'unresolved');
  assert.equal((await prior(ticket,await fetchReceipt(ticket))).status,'historical-receipt-matched');
  assert.equal(actualRpc,2);
  await assert.rejects(observer.unsafe(finishSql,finishArgs(r)),{code:'42501'});
  await assert.rejects(observer.unsafe(claimSql,claimArgs({...f.base,slot:2,...plan.steps[1],nonce:hex(5),challengeDigest:hex(6),proofDigest:hex(7)})),{code:'42501'});
  console.log('PASS: dropped finish acknowledgement reconciled via isolated read-only observer, replay blocked, second hold preserved, no extra RPC.');
  // Wrong SQL identities cannot access each other's functions, let alone the table.
  await assert.rejects(issuerA.unsafe(finishSql,finishArgs(r)));
  await assert.rejects(finisher.unsafe(claimSql,claimArgs({...f.base,slot:2,...plan.steps[1],nonce:hex(5),challengeDigest:hex(6),proofDigest:hex(7)})));
  // A separately authenticated finisher still cannot clear a mismatched proof.
  const {receiptDigest,...bad}=r;
  bad.proofDigest=hex(0);
  assert.equal((await finisher.unsafe(saveSql,[...finishArgs({...bad,receiptDigest}),canonical({payload:bad})]))[0].ok,false);
  assert.equal((await admin.unsafe('SELECT count(*)::int AS n FROM '+S+'.receipt_archive'))[0].n,1);
  console.log('PASS: archive failure rolled back finish, memory copy discarded, restricted archive recovered signed receipt after authority restart.');
  const s=(await admin.unsafe('SELECT state,next_slot FROM '+S+'.run_scope'))[0];
  assert.equal(s.state,'held');assert.equal(s.next_slot,2);
  assert.equal(Number((await admin.unsafe('SELECT count(*) AS n FROM engine_v2_mike_capacity.reservation'))[0].n),0);
  assert.equal(Number((await admin.unsafe('SELECT count(*) AS n FROM engine_v2_mike_capacity.batch'))[0].n),0);
  console.log('PASS: two authenticated issuer connections raced twice; exact lookup confirmed; denied reserve retained durable hold across reconstructed authority; no capacity mutations; role separation verified.');
 }finally{await Promise.all([observer,admin,issuerA,issuerB,finisher,...clients].map(c=>c.end({timeout:3})))}
});
