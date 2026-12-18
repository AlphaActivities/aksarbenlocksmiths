import test from 'node:test';
import assert from 'node:assert/strict';
import {admitMikeHeldOrFresh} from './mike-capacity-recovery-compose.review.mjs';
import {admitMikeRecovery} from './mike-capacity-admission.review.mjs';
import {launchOnce} from './mike-recovery-launch-guard.review.mjs';
import {makeMikeCapacityResume} from './mike-capacity-database.review.mjs';

const grantDigest='a'.repeat(64);
const id='mike-'+grantDigest;
const estimate={databaseBytes:1,storageBytes:1,requests:1,workflowSteps:1,browserMs:1};
const instanceId='alpha-v2-recovery-8019-'+grantDigest;
const input={assignmentId:'8019',grantDigest};

function ports(state='held') {
 const calls={reserve:0,resume:0,authorize:0,refresh:0,lookup:0};
 const p={
  refresh:async()=>{calls.refresh++},
  verifyAuthorization:async()=>{calls.authorize++},
  lookup:async(key)=>{calls.lookup++;assert.equal(key,id);return {authoritative:true,requestId:key,state,estimate}},
  reserve:async(key,budget)=>{calls.reserve++;assert.equal(key,id);assert.deepEqual(budget,estimate);return true},
  resume:async(key,budget)=>{calls.resume++;assert.equal(key,id);assert.deepEqual(budget,estimate);return true}
 };
 return {p,calls};
}

test('held reservation reuses matching hold without new allocation',async()=>{
 const {p,calls}=ports();
 assert.equal(await admitMikeHeldOrFresh({grantDigest,estimate},p),true);
 assert.deepEqual([calls.reserve,calls.resume,calls.lookup,calls.refresh],[0,1,1,1]);
 assert.ok(calls.authorize>=3);
});

test('absent reservation allocates once instead of resuming',async()=>{
 const {p,calls}=ports('absent');
 assert.equal(await admitMikeHeldOrFresh({grantDigest,estimate},p),true);
 assert.deepEqual([calls.reserve,calls.resume],[1,0]);
});

test('settled reservation cannot launch',async()=>{
 const {p,calls}=ports('settled');
 await assert.rejects(admitMikeHeldOrFresh({grantDigest,estimate},p),/settled/);
 assert.deepEqual([calls.reserve,calls.resume],[0,0]);
});

test('mismatched reservation and denied authorization fail closed',async()=>{
 const {p,calls}=ports('held');
 p.lookup=async()=>({requestId:id,authoritative:true,state:'held',estimate:{...estimate,requests:2}});
 await assert.rejects(admitMikeHeldOrFresh({grantDigest,estimate},p),/mismatch/);
 assert.deepEqual([calls.reserve,calls.resume],[0,0]);
 const bad=ports();
 bad.p.verifyAuthorization=async()=>{throw Error('expired grant')};
 await assert.rejects(admitMikeHeldOrFresh({grantDigest,estimate},bad.p),/expired grant/);
 assert.deepEqual([bad.calls.reserve,bad.calls.resume],[0,0]);
});

test('invalid or ambiguous SQL resume result fails closed',async()=>{
 const resume=makeMikeCapacityResume(async(strings,...args)=>{
  assert.match(strings.join('?'),/resume_mike_capacity/);
  assert.deepEqual(args,[id,JSON.stringify(estimate)]);
  return [{allowed:true}];
 });
 assert.equal(await resume(id,estimate),true);
 for (const rows of [[],[{allowed:'true'}],[{allowed:true},{allowed:false}]]) {
  await assert.rejects(makeMikeCapacityResume(async()=>rows)(id,estimate),/invalid resume result/);
 }
 await assert.rejects(resume('not-a-valid-id',estimate),/invalid reservation identity/);
});

test('held reservation and durable launch permit together create provider instance only once',async()=>{
 const {p,calls}=ports('held');
 let permitUsed=false,created=0,found=false;
 const launchPorts={
  verifyAuthorization:p.verifyAuthorization,
  consumeIntent:async()=>({acquired:!permitUsed&&(permitUsed=true),instanceId,grantDigest}),
  createUnique:async()=>{created++;found=true},
  lookup:async()=>found?{status:'found',instanceId,assignmentId:'8019',grantDigest}:{status:'not_found'}
 };
 async function recover() {
  return admitMikeRecovery({grantDigest,estimate},{
   reserve:(_,budget)=>admitMikeHeldOrFresh({grantDigest,estimate:budget},p),
   verifyAuthorization:p.verifyAuthorization,
   execute:()=>launchOnce({instanceId,input},launchPorts)
  });
 }
 const first=await recover();
 const second=await recover();
 assert.deepEqual(first,second);
 assert.equal(created,1);
 assert.equal(calls.reserve,0);
 assert.equal(calls.resume,2);
 assert.ok(calls.authorize>=6);
});
