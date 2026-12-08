import test from 'node:test';
import assert from 'node:assert/strict';
import {projectOvernightCommandCenter} from './overnight-command-center-view.mjs';
const now=Date.parse('2026-12-09T05:00:00Z'),digest='a'.repeat(64);
function fixture(){
 const checkpoint={version:1,revision:1,batchId:'0800',manifestDigest:digest,
  tasks:[{position:1,assignmentId:'8000',status:'verified',attempts:1,dependencies:[],
   receipt:{verified:true,digest:'b'.repeat(64),internalSecret:'never expose'}},
  {position:2,assignmentId:'8001',status:'queued',attempts:0,dependencies:[1]}],
  window:{startsAt:'2026-12-09T04:00:00Z',endsAt:'2026-12-09T12:00:00Z'},
  maxAttemptsPerTask:3,remainingOperations:20,maxSpendCents:0,spentCents:0,
  productionAllowed:false,liveCustomerWritesAllowed:false,customerNote:'private customer information'};
 const authorization={verified:true,batchId:'0800',manifestDigest:digest,
  revoked:false,productionAllowed:false,additionalSpend:0,
  expiresAt:Date.parse('2026-12-09T13:00:00Z'),
  windowStart:Date.parse('2026-12-09T04:00:00Z'),windowEnd:Date.parse('2026-12-09T12:00:00Z'),
  privateKey:'secret signing data'};
 return {checkpoint,authorization,now};
}
test('status projection exposes only approved numerical operational fields',()=>{
 const view=projectOvernightCommandCenter(fixture());
 assert.deepEqual({phase:view.phase,total:view.total,verified:view.verified,next:view.nextPosition},
  {phase:'eligible',total:2,verified:1,next:2});
 const out=JSON.stringify(view);
 assert(!out.includes('private')&&!out.includes('Secret')&&!out.includes('customer information'));
 assert(!out.includes('lease')&&!out.includes('manifestDigest')&&!out.includes('privateKey'));
 assert.equal(view.productionAllowed,false);
 assert.equal(view.additionalSpendCents,0);
});
test('revoked grant yields a paused owner status with no control escalation',()=>{
 const x=fixture();x.authorization.revoked=true;
 const view=projectOvernightCommandCenter(x);
 assert.equal(view.phase,'paused');
 assert.equal(view.holdReason,'independent-authorization');
});
