import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makePrivateOvernight0800Preflight} from './overnight-0800-pilot-preflight.mjs';
const entry=JSON.parse(readFileSync(new URL('./overnight-0800-grant.review.json',import.meta.url),'utf8'));
const env={ALPHA_V2_QUEUE:{connectionString:'postgres://synthetic.invalid/nonlive'}};
const registered={batchId:'0800',
 manifestDigest:'940b7695ffa0d1ce3bc83b451035c8a34292b92d38e8889683dbee7309c705d7',
 approvalCommit:'bd0a41001e20133e9f1274b17ccbc6848ab29873',
 registrationVerified:true,taskCount:1,firstAssignmentId:8018,
 sourceCommit:'61a05e351c739933f35bf91bd21533b20cedf89f',
 sourceRef:'preview/cloudflare',allowedPaths:['src/admin/admin.css']};
const checkpoint={batchId:'0800',manifestDigest:registered.manifestDigest,
 approvalCommit:registered.approvalCommit,enabled:true,revision:0,taskCount:1,
 windowStart:Date.parse('2026-12-08T06:00:00Z'),
 windowEnd:Date.parse('2026-12-08T20:00:00Z'),
 productionAllowed:false,additionalSpend:0};
function fixture({owner=true,registration=registered,active=false,
 revoked=false,runnerReady=true,readOnlyEnabled=true}={}){
 const events=[];
 const postgresFactory=(connection,config)=>{
  assert.equal(connection,env.ALPHA_V2_QUEUE.connectionString);
  assert.equal(config.prepare,false);events.push('connect');
  const sql=async(strings,...args)=>{
   assert.deepEqual(args,['0800']);
   const query=strings.join('?');
   if(query.includes('overnight_read_registration')){
    events.push('registration');
    return [{registration}];
   }
   if(query.includes('overnight_read_checkpoint')){
    events.push('checkpoint');
    return active?[{batch_id:'0800',checkpoint}]:[];
   }
   throw Error('Unexpected database query');
  };
  sql.end=async()=>events.push('close');
  return sql;
 };
 const requireOwner=async()=>{events.push('owner');return owner};
 const fetcher=async(url)=>{
  events.push('signer');
  return {ok:true,status:200,text:async()=>JSON.stringify(
   url.includes('/main/policies/revocations.json')?
   {version:1,revokedIds:revoked?['mike-overnight-0800']:[]}:entry)};
 };
 const inspectRunner=async()=>{
  events.push('runner');
  return {privateDeploymentVerified:runnerReady,
   protectedRoleVerified:runnerReady,ownerControlsVerified:runnerReady,
   productionAllowed:false,additionalSpend:0};
 };
 return {events,params:{env,postgresFactory,fetcher,requireOwner,inspectRunner,
  readClock:()=>Date.parse('2026-12-08T07:00:00Z'),readOnlyEnabled}};
}
test('real signer verifies in a read-only preflight but disabled checkpoint blocks launch',async()=>{
 const f=fixture();const p=makePrivateOvernight0800Preflight(f.params);
 const result=await p.readReadiness('0800');
 assert.equal(result.state,'blocked');
 assert.equal(result.reason,'checkpoint-unavailable');
 assert.equal(result.canLaunch,false);
 assert.deepEqual(f.events,['owner','connect','registration','close',
  'signer','signer','connect','checkpoint','close']);
});
test('synthetic matching fully enabled checkpoint only permits protected review, not execution',async()=>{
 const f=fixture({active:true});const p=makePrivateOvernight0800Preflight(f.params);
 const result=await p.readReadiness('0800');
 assert.equal(result.state,'protected-review-eligible');
 assert.equal(result.readyForProtectedReview,true);
 assert.equal(result.totalTasks,1);
 assert.equal(result.canLaunch,false);
 assert.equal(f.events.at(-1),'runner');
});
test('missing owner authorization and unapproved batch open no SQL connection or signer fetch',async()=>{
 const f=fixture({owner:false});const p=makePrivateOvernight0800Preflight(f.params);
 await assert.rejects(p.readReadiness('0800'),/Owner authorization required/);
 assert.deepEqual(f.events,['owner']);
 assert.throws(()=>p.readReadiness('0801'),/Unapproved private pilot identity/);
 assert.deepEqual(f.events,['owner']);
});
test('disabled registration transport will not read any database or independent grant',async()=>{
 const f=fixture({readOnlyEnabled:false});
 const p=makePrivateOvernight0800Preflight(f.params);
 await assert.rejects(p.readReadiness('0800'),/transport disabled/);
 assert.deepEqual(f.events,['owner']);
});
test('revoked signer or untrusted private deployment cannot accidentally produce launch readiness',async()=>{
 const a=fixture({revoked:true,active:true});
 await assert.rejects(makePrivateOvernight0800Preflight(a.params).readReadiness('0800'),
  /Independent overnight grant/);
 assert(!a.events.includes('runner'));
 const b=fixture({runnerReady:false,active:true});
 const result=await makePrivateOvernight0800Preflight(b.params).readReadiness('0800');
 assert.equal(result.reason,'private-runtime-not-ready');
 assert.equal(result.canLaunch,false);
});
