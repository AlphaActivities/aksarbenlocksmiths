import test from 'node:test';
import assert from 'node:assert/strict';
import {makeOvernightRegistrationPostgres} from './overnight-0800-registration-postgres.mjs';
import {verifyPublishedOvernight0800} from './overnight-0800-signer-readback.mjs';
import {readFileSync} from 'node:fs';
const env={ALPHA_V2_QUEUE:{connectionString:'postgres://synthetic.invalid/never-connected'}};
const entry=JSON.parse(readFileSync(new URL('./overnight-0800-grant.review.json',import.meta.url),'utf8'));
const good={batchId:'0800',
 manifestDigest:'940b7695ffa0d1ce3bc83b451035c8a34292b92d38e8889683dbee7309c705d7',
 approvalCommit:'bd0a41001e20133e9f1274b17ccbc6848ab29873',
 registrationVerified:true,taskCount:1,firstAssignmentId:8018,
 sourceCommit:'61a05e351c739933f35bf91bd21533b20cedf89f',
 sourceRef:'preview/cloudflare',allowedPaths:['src/admin/admin.css']};
function fixture({registration=good}={}){
 const events=[];
 const postgresFactory=(url,config)=>{
  events.push('connect');assert.equal(url,env.ALPHA_V2_QUEUE.connectionString);
  assert.equal(config.prepare,false);
  const sql=async(strings,...args)=>{
   events.push('query');
   assert.match(strings.join('?'),/engine_v2\.overnight_read_registration/);
   assert.deepEqual(args,['0800']);
   return [{registration}];
  };
  sql.end=async()=>events.push('close');
  return sql;
 };
 return {postgresFactory,events};
}
test('restricted durable registration is read without direct table SELECT and the SQL connection closes',async()=>{
 const f=fixture();
 const reader=makeOvernightRegistrationPostgres({env,postgresFactory:f.postgresFactory,enabled:true});
 const result=await reader.readRegistration({batchId:'0800'});
 assert.deepEqual(result,good);assert(Object.isFrozen(result));
 assert.deepEqual(f.events,['connect','query','close']);
});
test('transport is disabled by default and rejects cross-batch identity before connection',async()=>{
 const f=fixture(),off=makeOvernightRegistrationPostgres({env,postgresFactory:f.postgresFactory});
 await assert.rejects(off.readRegistration({batchId:'0800'}),/transport disabled/);
 const on=makeOvernightRegistrationPostgres({env,postgresFactory:f.postgresFactory,enabled:true});
 for(const id of ['002','0801',800,null])
  await assert.rejects(on.readRegistration({batchId:id}),/Unapproved overnight/);
 assert.deepEqual(f.events,[]);
});
test('mismatched protected database values never become verified signer authority',async()=>{
 for(const invalid of [
  {...good,approvalCommit:'0'.repeat(40)},
  {...good,manifestDigest:'bad'},
  {...good,sourceCommit:'0'.repeat(40)},
  {...good,allowedPaths:['src/admin/main.tsx']},
  {...good,taskCount:2},
  {...good,registrationVerified:false},
  {...good,secret:'should never exist'}
 ]){
  const f=fixture({registration:invalid});
  const reader=makeOvernightRegistrationPostgres({env,postgresFactory:f.postgresFactory,enabled:true});
  await assert.rejects(reader.readRegistration({batchId:'0800'}),/Untrusted overnight registration/);
  assert.equal(f.events.at(-1),'close');
 }
});
test('real protected registration can be matched to real v3 Ed25519 signer artifact with unrevoked ledger',async()=>{
 const f=fixture(),reader=makeOvernightRegistrationPostgres({env,postgresFactory:f.postgresFactory,enabled:true});
 const registration=await reader.readRegistration({batchId:'0800'});
 const urls=[];
 const signed=await verifyPublishedOvernight0800({registered:registration,
  readClock:()=>Date.parse('2026-12-08T07:00:00Z'),
  fetcher:async(url)=>{
   urls.push(url);
   return {ok:true,status:200,text:async()=>JSON.stringify(
    url.includes('/main/policies/revocations.json')?{version:1,revokedIds:[]}:entry)};
  }});
 assert.equal(signed.verified,true);
 assert.equal(signed.firstAssignmentId,8018);
 assert.equal(signed.taskCount,1);
 assert.equal(signed.productionAllowed,false);
 assert.equal(signed.additionalSpend,0);
 assert.equal(f.events.at(-1),'close');
 assert.equal(urls.length,2);
});
