import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {plan} from './mike-github-route-fixture.review.mjs';
const p=plan(), data=JSON.parse(p.canonical);
const schema='engine_v2_mike_github_route_fixture';
const q=x=>"'"+String(x).replaceAll("'","''")+"'";
function sql(query,role=null,allowFailure=false){
 const r=spawnSync('psql',['-X','-At','-v','ON_ERROR_STOP=1','-c',(role?'SET ROLE '+role+'; ':'')+query],{encoding:'utf8'});
 if(allowFailure){assert.notEqual(r.status,0);return;}
 assert.equal(r.status,0,r.stderr);return r.stdout.trim().split('\n').at(-1);
}
const claimRole='mike_route_claim_fixture',observeRole='mike_route_observe_fixture';
const params=o=>[q(p.digest),q(data.grantDigest),o.slot,q(o.digest)].join(',');
const call=(name,args,role,fail=false)=>sql('SELECT '+schema+'.'+name+'('+args+')',role,fail);
const first=data.ops[0],second=data.ops[1];
assert.equal(call('claim',params(first),claimRole),'f');
assert.equal(call('reserve',q(p.canonical)+','+q(p.digest),'mike_route_owner_fixture'),'t');
assert.equal(call('reserve',q(p.canonical)+','+q(p.digest),'mike_route_owner_fixture'),'f');
assert.equal(call('observe',params(first),observeRole),'f');
assert.equal(call('claim',params(second),claimRole),'f');
sql('SELECT * FROM '+schema+'.operation',claimRole,true);
call('settle',params(first)+','+q('a'.repeat(64)),claimRole,true);
for(const o of data.ops){
 assert.equal(call('claim',params(o),claimRole),'t');
 assert.equal(call('claim',params(o),claimRole),'f');
 assert.equal(call('observe',params(o),observeRole),'t');
 if(o.slot<data.ops.length)assert.equal(call('claim',params(data.ops[o.slot]),claimRole),'f');
 const proof=createHash('sha256').update('synthetic independent fixture '+o.slot).digest('hex');
 assert.equal(call('settle',params(o)+','+q(proof),observeRole),'t');
 assert.equal(call('observe',params(o),observeRole),'f');
}
assert.equal(sql('SELECT count(*) FROM '+schema+'.operation WHERE terminal_at IS NOT NULL'),String(data.ops.length));
sql('UPDATE '+schema+'.reservation SET revoked=true');
assert.equal(call('claim',params(first),claimRole),'f');
console.log('PASS: '+data.ops.length+' durable synthetic route slots, global reservation, separate claim/observer roles, committed readback before effect, replay and unresolved next-slot denial; no live grants or effects');
