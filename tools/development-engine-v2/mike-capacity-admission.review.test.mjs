import test from 'node:test';
import assert from 'node:assert/strict';
import {admitMikeRecovery} from './mike-capacity-admission.review.mjs';
import {limits} from './mike-capacity.review.mjs';
const input=()=>({grantDigest:'a'.repeat(64),estimate:Object.fromEntries(Object.keys(limits).map(k=>[k,1]))});
function fixture(){const calls=[];return {calls,verifyAuthorization:async()=>{calls.push('auth')},reserve:async()=>{calls.push('reserve');return true},execute:async()=>{calls.push('execute');return 'done'}}}
test('authorization and reservation precede execution',async()=>{const d=fixture();assert.equal(await admitMikeRecovery(input(),d),'done');assert.deepEqual(d.calls,['auth','reserve','auth','execute'])});
test('denied reservation never executes',async()=>{const d=fixture();d.reserve=async()=>false;await assert.rejects(admitMikeRecovery(input(),d));assert.deepEqual(d.calls,['auth'])});
test('invalid estimate never calls providers',async()=>{const d=fixture(),i=input();i.estimate.requests=0;await assert.rejects(admitMikeRecovery(i,d));assert.deepEqual(d.calls,[])});
test('authorization expiry after reservation prevents execution',async()=>{const d=fixture();let n=0;d.verifyAuthorization=async()=>{if(++n===2)throw Error('expired')};await assert.rejects(admitMikeRecovery(input(),d),/expired/);assert.deepEqual(d.calls,['reserve'])});
test('reservation failure prevents execution',async()=>{const d=fixture();d.reserve=async()=>{throw Error('offline')};await assert.rejects(admitMikeRecovery(input(),d),/offline/);assert.deepEqual(d.calls,['auth'])});
test('ambiguous reservation response rejected',async()=>{const d=fixture();d.reserve=async()=>({allowed:true});await assert.rejects(admitMikeRecovery(input(),d));assert.deepEqual(d.calls,['auth'])});
test('execution failure propagates without retry',async()=>{const d=fixture();d.execute=async()=>{d.calls.push('execute');throw Error('failed')};await assert.rejects(admitMikeRecovery(input(),d),/failed/);assert.deepEqual(d.calls,['auth','reserve','auth','execute'])});
