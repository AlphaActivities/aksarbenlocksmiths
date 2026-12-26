// Disposable GitHub CI PostgreSQL only. No live connection adapter or credentials.
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {limits} from './mike-capacity.review.mjs';
import {mikeCapacitySourcePinDigest,makeMikeRestrictedTelemetryPublisher,makeMikeRestrictedReservationPorts,makeMikeRestrictedAccountingPorts} from './mike-capacity-restricted-ports.review.mjs';
import {reconcileMikeCapacity} from './mike-capacity-reconciliation.review.mjs';
const keys=Object.keys(limits);
const psql=cmd=>execFileSync('psql',['-X','-Atq','-v','ON_ERROR_STOP=1','-c',cmd],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
const literal=v=>"'"+String(v).replaceAll("'","''")+"'";
const fixtureRole=role=>async(strings,...values)=>{
 const sql=strings.reduce((a,s,i)=>a+s+(i<values.length?literal(values[i]):''),'');
 const out=psql('SET standard_conforming_strings=on; SET ROLE '+role+'; SELECT row_to_json(q)::text FROM ('+sql+') q');
 return out?out.split('\n').map(line=>JSON.parse(line)):[];
};
const pins=Object.fromEntries(keys.map(k=>[k,{provider:'synthetic-fixture',scopeId:k}]));
const id='mike-'+'a'.repeat(64), other='mike-'+'b'.repeat(64), terminalDigest='c'.repeat(64);
const estimate={...Object.fromEntries(keys.map(k=>[k,1])),databaseBytes:300000000};
test('real restricted PostgreSQL ports: publish, reserve, replay, terminal coverage, settle and reconcile', {skip:process.env.MIKE_DORMANT_BOOTSTRAP==='true'}, async()=>{
 // CI job alone creates this fixture and sets the synthetic pin as fixture admin.
 assert.equal(process.env.PGDATABASE,'postgres');
 assert.equal(process.env.MIKE_DISPOSABLE_FIXTURE,'true');
 assert.equal(process.env.PGHOST,'localhost');
 const pin=await mikeCapacitySourcePinDigest(pins);
 psql("UPDATE engine_v2_mike_capacity.state SET pin="+literal(pin)+" WHERE singleton");
 let sampleAt=Date.now()-1;
 const readers=Object.fromEntries(keys.map(k=>[k,async({resource,periodStart})=>({resource,...pins[k],scope:'account-wide',complete:true,authoritative:true,sampled:false,periodStart,used:1,usedUpperBound:2,observedAt:sampleAt,coveredThrough:sampleAt,validThrough:sampleAt+20000})]));
 const publisher=makeMikeRestrictedTelemetryPublisher({sql:fixtureRole('mike_capacity_telemetry_review'),readers,pinnedSources:pins,expectedPinDigest:pin});
 const r=makeMikeRestrictedReservationPorts(fixtureRole('mike_capacity_reservation_review'));
 assert.equal((await r.lookup(id)).state,'absent');
 assert.equal(await r.reserve(id,estimate),false);
 const batch=await publisher();assert.equal(batch.published,true);assert.equal(batch.executionAuthorized,false);
 assert.equal((await publisher()).published,false);
 assert.equal(await r.reserve(id,estimate),true);
 assert.equal(await r.reserve(id,estimate),false);
 assert.equal(await r.resume(id,estimate),true);
 assert.equal(await r.reserve(other,estimate),false);
 assert.equal((await r.lookup(id)).state,'held');
 const terminalAt=Date.now()-1;
 const a=makeMikeRestrictedAccountingPorts({sql:fixtureRole('mike_capacity_accounting_review'),verifyTerminalEvidence:async requestId=>({verified:true,requestId,terminalDigest,terminalAt,coveredAt:terminalAt})});
 assert.equal(await a.recordTerminal(id),true);
 assert.equal(await a.recordTerminal(id),true);
 assert.equal(await r.resume(id,estimate),false);
 assert.equal(await a.settle(id),false);
 const rec=await reconcileMikeCapacity({grantDigest:id.slice(5),estimate},{lookup:r.lookup,verifyAuthorization:async()=>{}});
 assert.equal(rec.state,'terminal');assert.equal(rec.mayLaunch,false);
 sampleAt=Date.now()-1;
 assert.equal((await publisher()).published,true);
 assert.equal(await a.settle(id),true);assert.equal(await a.settle(id),true);
 assert.equal((await r.lookup(id)).state,'settled');
 assert.equal(await r.reserve(id,estimate),false);
 assert.equal(await r.reserve(other,estimate),true);
 assert.equal(await makeMikeRestrictedTelemetryPublisher({sql:fixtureRole('mike_capacity_reservation_review'),readers,pinnedSources:pins,expectedPinDigest:pin})().then(v=>v.published),false);
 await assert.rejects(makeMikeRestrictedReservationPorts(fixtureRole('mike_capacity_telemetry_review')).reserve('mike-'+'d'.repeat(64),estimate));
 assert.equal(psql('SELECT count(*) FROM engine_v2_mike_capacity.reservation WHERE settled_at IS NOT NULL'),'1');
});

test('dormant bootstrap connects to restricted ports but refuses mutations', {skip:process.env.MIKE_DORMANT_BOOTSTRAP!=='true'}, async()=>{
 assert.equal(process.env.PGDATABASE,'postgres');
 assert.equal(process.env.MIKE_DISPOSABLE_FIXTURE,'true');
 assert.equal(process.env.PGHOST,'localhost');
 const state=()=>psql("SELECT CASE WHEN NOT enabled AND NOT retired AND pin IS NULL AND batch_id IS NULL THEN 'dormant' ELSE 'unexpected' END FROM engine_v2_mike_capacity.state WHERE singleton");
 const untouched=()=>{
  assert.equal(state(),'dormant');
  assert.equal(psql('SELECT count(*) FROM engine_v2_mike_capacity.batch'),'0');
  assert.equal(psql('SELECT count(*) FROM engine_v2_mike_capacity.reservation'),'0');
  assert.equal(psql("SELECT count(*) FROM pg_roles WHERE rolname LIKE 'mike_capacity_%_review' AND rolcanlogin"),'0');
 };
 untouched();
 const pin=await mikeCapacitySourcePinDigest(pins);
 const sampleAt=Date.now()-1;
 const readers=Object.fromEntries(keys.map(k=>[k,async({resource,periodStart})=>({
  resource,...pins[k],scope:'account-wide',complete:true,authoritative:true,sampled:false,
  periodStart,used:1,usedUpperBound:2,observedAt:sampleAt,coveredThrough:sampleAt,validThrough:sampleAt+20000
 })]));
 const publish=makeMikeRestrictedTelemetryPublisher({sql:fixtureRole('mike_capacity_telemetry_review'),readers,pinnedSources:pins,expectedPinDigest:pin});
 const reservation=makeMikeRestrictedReservationPorts(fixtureRole('mike_capacity_reservation_review'));
 const accounting=makeMikeRestrictedAccountingPorts({sql:fixtureRole('mike_capacity_accounting_review'),
  verifyTerminalEvidence:async requestId=>({verified:true,requestId,terminalDigest,terminalAt:sampleAt,coveredAt:sampleAt})});
 const result=await publish();
 assert.equal(result.published,false);
 assert.equal(result.executionAuthorized,false);
 assert.equal(result.migrationAuthorized,false);
 assert.equal(result.reason,'ledger rejected batch');
 assert.equal(await reservation.reserve(id,estimate),false);
 assert.equal(await reservation.resume(id,estimate),false);
 assert.equal((await reservation.lookup(id)).state,'absent');
 assert.equal(await accounting.recordTerminal(id),false);
 assert.equal(await accounting.settle(id),false);
 await assert.rejects(makeMikeRestrictedReservationPorts(fixtureRole('mike_capacity_telemetry_review')).reserve(id,estimate));
 untouched();
});
