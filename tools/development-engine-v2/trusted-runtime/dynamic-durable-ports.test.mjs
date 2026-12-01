import test from 'node:test';
import assert from 'node:assert/strict';
import {durableAcceptancePorts} from './dynamic-durable-ports.mjs';
function fixture(){
 const base='a'.repeat(40),sha='b'.repeat(40),digest='c'.repeat(64),position=1;
 const receipt={base,sha,digest,position};
 const calls=[];
 const step={sleep:async(n)=>calls.push(n),do:async(n,o,f)=>{assert.equal(o.retries.limit,0);calls.push(n);return f()}};
 const transport={submit:async()=>receipt,poll:async()=>({state:'passed',receipt})};
 return {calls,transport,receipt,input:{base,candidate:{},digest,position},api:durableAcceptancePorts({step,transport,batchId:'002',position})};
}
test('durable submission and acceptance',async()=>{const f=fixture();assert.deepEqual(await f.api.testCandidate(f.input),f.receipt);assert.equal(f.calls.length,4)});
test('pending polling bounded',async()=>{const f=fixture();f.transport.poll=async()=>({state:'pending'});await assert.rejects(f.api.testCandidate(f.input),/limit/);assert.equal(f.calls.filter(x=>x.includes('-poll-')).length,20)});
test('wrong receipt rejected',async()=>{const f=fixture();f.transport.poll=async()=>({state:'passed',receipt:{...f.receipt,sha:'d'.repeat(40)}});await assert.rejects(f.api.testCandidate(f.input),/mismatch/)});
test('wrong position rejected before submission',async()=>{const f=fixture();await assert.rejects(f.api.testCandidate({...f.input,position:2}));assert.equal(f.calls.length,0)});
