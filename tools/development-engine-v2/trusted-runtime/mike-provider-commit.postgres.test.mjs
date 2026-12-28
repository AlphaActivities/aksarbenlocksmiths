// Disposable localhost PostgreSQL 17 only.
import test from 'node:test';
import assert from 'node:assert/strict';
import postgres from 'postgres';
import {makeProviderObserver,makeProviderAudit,observerQuery} from '../mike-provider-commit.review.mjs';
const h=c=>c.repeat(64);
const ticket=Object.freeze({scope:'mike:8019:disposable',grantDigest:h('a'),manifestDigest:h('b'),releaseDigest:h('c'),slot:1,nonce:h('d'),challengeDigest:h('e'),proofDigest:h('f')});
const args=Object.values(ticket).slice(1);
const S='mike_provider_commit_fixture';
const apply='SELECT '+S+'.apply_fixture($1::text,$2::text,$3::text,$4::integer,$5::text,$6::text,$7::text) AS ok';
test('provider commit survives missing receipt, separate observer verifies actual journal',async()=>{
 assert.equal(process.env.MIKE_RUNTIME_IDENTITY_DISPOSABLE,'yes');
 assert.equal(process.env.PGHOST,'localhost');assert.equal(process.env.PGDATABASE,'postgres');assert.equal(process.env.PGUSER,'postgres');assert.equal(process.env.PGPASSWORD,'fixture');
 const conn=(username,password)=>postgres({host:'localhost',port:5432,database:'postgres',username,password,max:1,ssl:false,prepare:false,connect_timeout:5});
 const admin=conn('postgres','fixture'),a=conn('mike_provider_fixture_operator','fixture-provider-operator-only'),b=conn('mike_provider_fixture_operator','fixture-provider-operator-only');
 let observer=conn('mike_provider_fixture_observer','fixture-provider-observer-only');
 const k=await crypto.subtle.generateKey('Ed25519',true,['sign','verify']),publicKeyHex=Buffer.from(await crypto.subtle.exportKey('raw',k.publicKey)).toString('hex');
 const config={mode:'disposable-fixture-only',publicKeyHex,sign:async bytes=>Buffer.from(await crypto.subtle.sign('Ed25519',k.privateKey,bytes)).toString('hex')};
 let signCount=0;
 const reader=()=>makeProviderObserver({...config,sign:async bytes=>{signCount++;return config.sign(bytes)},readOnlyTransaction:(sql,params)=>observer.begin('read only',async tx=>Array.from(await tx.unsafe(sql,params),r=>({...r})))});
 const counts=async()=>{const rows=await admin.unsafe('SELECT (SELECT count(*)::int FROM '+S+'.effect) AS effects,(SELECT count(*)::int FROM '+S+'.journal) AS journals');return [rows[0].effects,rows[0].journals]};
 try{
  let collect=await reader();
  assert.equal(await collect(ticket),null);assert.equal(signCount,0);
  assert.equal((await a.unsafe(apply,[...args.slice(0,6),h('0')]))[0].ok,false);
  await assert.rejects(a.begin(async tx=>{assert.equal((await tx.unsafe(apply,args))[0].ok,true);assert.equal(await collect(ticket),null);throw Error('simulated rollback before commit')}),/simulated rollback/);
  assert.deepEqual(await counts(),[0,0]);assert.equal(await collect(ticket),null);
  // Simulate the winner committing but its caller losing the result before signing.
  const race=await Promise.allSettled([a,b].map(db=>db.begin(async tx=>(await tx.unsafe(apply,args))[0].ok).then(ok=>{if(ok)throw Error('simulated lost commit acknowledgement');return ok})));
  assert.equal(race.filter(x=>x.status==='rejected'&&x.reason.message==='simulated lost commit acknowledgement').length,1);
  assert.equal(race.filter(x=>x.status==='fulfilled'&&x.value===false).length,1);
  assert.deepEqual(await counts(),[1,1]);assert.equal(signCount,0);
  // Close old observer and construct a new reader with the independent key;
  // no memory receipt or result from the caller is supplied.
  await observer.end({timeout:3});observer=conn('mike_provider_fixture_observer','fixture-provider-observer-only');collect=await reader();
  const audit=await makeProviderAudit(config);
  assert.equal(await collect({...ticket,nonce:h('0')}),null);
  const e=await collect(ticket);assert.ok(e);assert.equal(signCount,1);
  assert.equal((await audit(ticket,e)).status,'fixture-commit-observed');
  assert.equal((await audit(ticket,e)).retry,false);
  assert.equal((await a.unsafe(apply,args))[0].ok,false);
  await assert.rejects(observer.unsafe(apply,args),{code:'42501'});
  await assert.rejects(a.unsafe(observerQuery,args),{code:'42501'});
  for(const db of [a,b,observer]){
   for(const table of ['claim','effect','journal'])await assert.rejects(db.unsafe('SELECT * FROM '+S+'.'+table),{code:'42501'});
   await assert.rejects(db.unsafe('SET ROLE mike_provider_fixture_owner'),{code:'42501'});
  }
  await assert.rejects(a.unsafe('UPDATE '+S+'.journal SET effect_value=1'),{code:'42501'});
  assert.deepEqual(await counts(),[1,1]);
  console.log('PASS: independent committed journal recovered without caller receipt; rollback, visibility, duplicate race, restart and role separation verified.');
 }finally{await Promise.all([admin,a,b,observer].map(db=>db.end({timeout:3})))}
});
