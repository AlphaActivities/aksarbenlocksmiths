import test from 'node:test';
import assert from 'node:assert/strict';
import {makePhaseHostLifecycleReview} from './phase-host-lifecycle.review.mjs';
const h=x=>x.repeat(64);const input=phase=>{const operation={kind:'capture-phase',phase,digest:h(phase==='before'?'a':'b'),slot:phase==='before'?9:25,payload:{version:phase,commit:phase,maxBytesEach:200000}};return {phase,operation,ticket:{planDigest:h('c'),grantDigest:h('d'),operationDigest:operation.digest,slot:operation.slot},release:{version:phase,commit:phase}}};
function fixture(fail=''){
 const calls=[];const host=makePhaseHostLifecycleReview({mode:'disposable-host-lifecycle-review-only',
 verifyLease:async()=>{calls.push('lease');return fail!=='lease'},
 start:async i=>{calls.push('start');if(fail==='ambiguous')throw Error('unknown');return {phase:i.phase,containerId:h('f'),operationDigest:i.operation.digest}},
 runRenderer:async()=>{calls.push('render');return {exitCode:fail==='renderer'?1:0,timedOut:false,oomKilled:false}},
 quarantine:async()=>{calls.push('quarantine');return [390,820,1440].map(width=>({width,height:1000,bytes:Buffer.alloc(100)}))},
 stopAndObserve:async()=>{calls.push('stop');return {stopped:fail!=='stop',expected:{},receipt:{}}},
 verifyClosure:async()=>{calls.push('proof');return {verified:fail!=='closure',closed:true,phase:'before',planDigest:h('c'),operationDigest:h('a'),ledgerSlot:9,proofDigest:h('e')}},
 cleanup:async x=>{calls.push('cleanup:'+x.started+':'+x.stopped);return fail!=='cleanup'}
 });return {host,calls};
}
test('phase host launch, quarantine, independent stop, proof and cleanup precede output',async()=>{const f=fixture();const r=await f.host(input('before'));assert.equal(r.files.length,3);assert.equal(r.executionAuthorized,false);assert.deepEqual(f.calls,['lease','start','lease','render','quarantine','stop','proof','lease','cleanup:true:true'])});
for(const failure of ['lease','ambiguous','renderer','stop','closure','cleanup'])test('hold and bounded reconciliation on '+failure,async()=>{const f=fixture(failure);const r=await f.host(input('before'));assert.equal(r.hold,true);assert.equal(r.files,undefined);assert.ok(f.calls.some(x=>x.startsWith('cleanup:')));const n=f.calls.length;assert.equal((await f.host(input('before'))).hold,true);assert.equal((await f.host(input('after'))).hold,true);assert.equal(f.calls.length,n)});
test('AFTER without closed BEFORE cannot start',async()=>{const f=fixture();assert.equal((await f.host(input('after'))).hold,true);assert.equal(f.calls.length,0)});
