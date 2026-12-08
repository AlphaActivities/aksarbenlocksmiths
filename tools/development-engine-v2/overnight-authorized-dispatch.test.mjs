import test from 'node:test';
import assert from 'node:assert/strict';
import {dispatchVerifiedOvernight} from './overnight-authorized-dispatch.mjs';
const digest='c'.repeat(64),now=Date.now();
const sample=()=>{const calls=[],registered={batchId:'0800',manifestDigest:digest,registrationVerified:true,approvalCommit:'a'.repeat(40),taskCount:300},grant={verified:true,batchId:'0800',manifestDigest:digest,revoked:false,productionAllowed:false,additionalSpend:0,taskCount:300,expiresAt:now+86400000,windowStart:now-3600000,windowEnd:now+3600000};return {calls,registered,grant,ports:{readRegistered:async()=>{calls.push('registered');return registered},readClock:async()=>now,verifyIndependentSigner:async()=>{calls.push('signed');return grant},findInstance:async()=>{calls.push('find');return null},createInstance:async x=>{calls.push('create');assert.equal(x.taskCount,300);assert.equal(x.productionAllowed,false);assert.equal(x.additionalSpend,0);return {instanceId:x.instanceId,manifestDigest:digest,status:'queued'}}}}};
test('authentic separately registered 300 task overnight batch may queue once',async()=>{const x=sample();assert.deepEqual(await dispatchVerifiedOvernight({batchId:'0800',manifestDigest:digest,ports:x.ports}),{status:'queued',batchId:'0800',instanceId:'alpha-v2-activation-0800-v1'});assert.deepEqual(x.calls,['registered','signed','find','create']);});
test('matching prior Cloudflare instance never duplicates',async()=>{const x=sample();x.ports.findInstance=async()=>({instanceId:'alpha-v2-activation-0800-v1',manifestDigest:digest});assert.equal((await dispatchVerifiedOvernight({batchId:'0800',manifestDigest:digest,ports:x.ports})).status,'already-present');assert(!x.calls.includes('create'));});
test('revoked permission, mismatch or insufficient task authorization fails before dispatch',async()=>{const mutations=[x=>{x.grant.revoked=true},x=>{x.grant.taskCount=1},x=>{x.registered.registrationVerified=false},x=>{x.registered.manifestDigest='e'.repeat(64)},x=>{x.grant.productionAllowed=true},x=>{x.grant.expiresAt=now-1},x=>{x.grant.windowStart=now+100000},x=>{x.grant.windowEnd=now-1},x=>{x.grant.windowEnd=now+17*3600000},x=>{x.grant.windowEnd=now+90000000}];for(const mut of mutations){const x=sample();mut(x);await assert.rejects(dispatchVerifiedOvernight({batchId:'0800',manifestDigest:digest,ports:x.ports}));assert(!x.calls.includes('create'));}});
test('existing workflow with different digest is a hard collision',async()=>{const x=sample();x.ports.findInstance=async()=>({instanceId:'alpha-v2-activation-0800-v1',manifestDigest:'f'.repeat(64)});await assert.rejects(dispatchVerifiedOvernight({batchId:'0800',manifestDigest:digest,ports:x.ports}),/collision/);});
test('completed original Batch 002 cannot be relaunched by reusable dispatcher',async()=>{const x=sample();await assert.rejects(dispatchVerifiedOvernight({batchId:'002',manifestDigest:digest,ports:x.ports}),/inputs missing/);assert.equal(x.calls.length,0);});

test('unsigned or missing explicit grant window cannot create a Cloudflare instance',async()=>{const x=sample();delete x.grant.windowStart;await assert.rejects(dispatchVerifiedOvernight({batchId:'0800',manifestDigest:digest,ports:x.ports}),/signer scope missing/);assert(!x.calls.includes('find'));assert(!x.calls.includes('create'));});

test('trusted dispatch clock must be present and finite before verification or Workflow creation',async()=>{
 for(const change of [p=>delete p.readClock,p=>p.readClock=async()=>NaN]){
  const x=sample();change(x.ports);
  await assert.rejects(dispatchVerifiedOvernight({batchId:'0800',manifestDigest:digest,ports:x.ports}),/clock|inputs missing/);
  assert(!x.calls.includes('signed'));
  assert(!x.calls.includes('create'));
 }
});
test('trusted dispatch clock rejects future signed time window independent of host clock',async()=>{
 const x=sample();x.ports.readClock=async()=>now-2*3600000;
 await assert.rejects(dispatchVerifiedOvernight({batchId:'0800',manifestDigest:digest,ports:x.ports}),/signer scope missing/);
 assert(!x.calls.includes('find'));
 assert(!x.calls.includes('create'));
});
