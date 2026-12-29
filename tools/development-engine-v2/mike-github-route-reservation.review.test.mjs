import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {makeGithubRouteControllerReview} from './mike-github-route-plan.review.mjs';
import {plan} from './mike-github-route-fixture.review.mjs';
const p=plan(), data=JSON.parse(p.canonical);
const schema='engine_v2_mike_github_route_fixture';
const q=x=>"'"+String(x).replaceAll("'","''")+"'";
function sql(query,role=null,allowFailure=false){
 const owner=role==='mike_route_owner_fixture';
 const r=spawnSync('psql',['-X','-At','-v','ON_ERROR_STOP=1','-c',(owner?'SET ROLE '+role+'; ':'')+query],{encoding:'utf8',env:{...process.env,...(role&&!owner?{PGUSER:role}:{})}});
 if(allowFailure){assert.notEqual(r.status,0);return;}
 assert.equal(r.status,0,r.stderr);return r.stdout.trim().split('\n').at(-1);
}
const claimRole='mike_route_claim_login_fixture',observeRole='mike_route_observe_login_fixture',mediatorRole='mike_route_mediator_login_fixture';
const isStorage=o=>['private-create','private-read'].includes(o.kind);
const hash=x=>createHash('sha256').update(x).digest('hex');
const brokerArgs=o=>[hash('jti:'+o.slot),hash('binding:'+o.slot),hash('lease:'+o.slot)].map(q).join(',');
const consumeArgs=o=>[hash('lease:'+o.slot),hash('binding:'+o.slot),hash('request:'+o.slot)].map(q).join(',');
const params=o=>[q(p.digest),q(data.grantDigest),o.slot,q(o.digest)].join(',');
const call=(name,args,role,fail=false)=>sql('SELECT '+schema+'.'+name+'('+args+')',role,fail);
const first=data.ops[0],second=data.ops[1];
assert.equal(call('claim',params(first),claimRole),'f');
const effects={},journal=[];
for(const kind of new Set(data.ops.map(o=>o.kind)))effects[kind]=async(o,t)=>{
 assert.equal(call('observe',params(o),observeRole),'t');
 if(o.slot<data.ops.length)assert.equal(call('claim',params(data.ops[o.slot]),claimRole),'f');
 if(isStorage(o)){
  assert.equal(call('consume_broker',params(o)+','+consumeArgs(o),mediatorRole),'f');
  assert.equal(call('observe_broker',params(o)+','+brokerArgs(o),observeRole),'t');
  assert.equal(call('observe_broker',params(o)+','+brokerArgs(o),observeRole),'f');
  assert.equal(call('settle',params(o)+','+q(hash('premature:'+o.slot)),observeRole),'f');
  call('consume_broker',params(o)+','+consumeArgs(o),claimRole,true);
  assert.equal(call('consume_broker',params(o)+','+[q(hash('wrong')),q(hash('binding:'+o.slot)),q(hash('request:'+o.slot))].join(','),mediatorRole),'f');
  assert.equal(call('consume_broker',params(o)+','+consumeArgs(o),mediatorRole),'t');
  assert.equal(call('consume_broker',params(o)+','+consumeArgs(o),mediatorRole),'f');
  assert.equal(call('observe_broker',params(o)+','+brokerArgs(o),observeRole),'f');
 }
 journal.push(o.slot);
 return {fixtureOnly:true,slot:o.slot};
};
const run=makeGithubRouteControllerReview({
 plan:p,
 verifyPlan:async candidate=>candidate.digest===p.digest,
 reservePlan:async candidate=>{
  assert.equal(call('reserve',q(candidate.canonical)+','+q(candidate.digest),'mike_route_owner_fixture'),'t');
  assert.equal(call('reserve',q(candidate.canonical)+','+q(candidate.digest),'mike_route_owner_fixture'),'f');
  assert.equal(call('observe',params(first),observeRole),'f');
  assert.equal(call('claim',params(second),claimRole),'f');
  sql('SELECT * FROM '+schema+'.operation',claimRole,true);
  call('settle',params(first)+','+q('a'.repeat(64)),claimRole,true);
  return true;
 },
 verifyLease:async t=>t.planDigest===p.digest,
 claim:async t=>{
  const o=data.ops[t.slot-1];assert.equal(t.operationDigest,o.digest);
  if(isStorage(o)){
   assert.equal(call('claim',params(o),claimRole),'f');
   const earlier=data.ops.slice(0,o.slot-1).find(isStorage);
   if(earlier)assert.equal(call('claim_broker',params(o)+','+[q(hash('jti:'+earlier.slot)),q(hash('binding:'+o.slot)),q(hash('lease:'+o.slot))].join(','),claimRole),'f');
   assert.equal(call('claim_broker',params(o)+','+brokerArgs(o),claimRole),'t');
   assert.equal(call('claim_broker',params(o)+','+brokerArgs(o),claimRole),'f');
  }else{
   assert.equal(call('claim',params(o),claimRole),'t');
   assert.equal(call('claim',params(o),claimRole),'f');
  }
  return true;
 },
 observe:async t=>{const o=data.ops[t.slot-1];assert.equal(call('observe',params(o),observeRole),'t');return {status:'persistent-reservation-observed',planDigest:t.planDigest,operationDigest:t.operationDigest,slot:t.slot,hold:true}},
 effects,
 terminal:async(t,result)=>{
  assert.equal(result.fixtureOnly,true);assert.equal(result.slot,t.slot);
  const proofDigest=createHash('sha256').update('synthetic independent fixture '+t.slot).digest('hex');
  assert.equal(call('settle',params(data.ops[t.slot-1])+','+q(proofDigest),observeRole),'t');
  return {status:'independent-operation-success',planDigest:t.planDigest,operationDigest:t.operationDigest,slot:t.slot,proofDigest};
 },
 verifyTerminal:async(t,proof)=>call('settled',params(data.ops[t.slot-1])+','+q(proof.proofDigest),observeRole)==='t'
});
assert.equal((await run()).status,'fixture-sequence-complete');
assert.deepEqual(journal,data.ops.map(o=>o.slot));
await assert.rejects(run());
assert.equal(sql('SELECT count(*) FROM '+schema+'.operation WHERE terminal_at IS NOT NULL'),String(data.ops.length));
assert.equal(sql('SELECT count(*) FROM '+schema+'.operation WHERE consumed_at IS NOT NULL AND kind IN (\'private-create\',\'private-read\')'),'12');
sql('UPDATE '+schema+'.reservation SET revoked=true');
assert.equal(call('claim',params(first),claimRole),'f');
console.log('PASS: '+data.ops.length+' durable synthetic route slots, global reservation, controller with separate claim/observer logins, committed readback before effect, replay and unresolved next-slot denial; 12 distinct broker slot/JTI/consume records under separate mediator login; no live grants or effects');

