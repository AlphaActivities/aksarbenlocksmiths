import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assertSequentialSource as check} from './sequential-source-guard.mjs';
const a='a'.repeat(40), b='b'.repeat(40);
const receipt={position:1,status:'verified',staging:{state:'verified',sha:a}};
test('initial pinned source',()=>assert.equal(check({position:1,sourceSha:a}),true));
test('matching predecessor',()=>assert.equal(check({position:2,sourceSha:a,previousReceipt:receipt}),true));
test('reject stale source',()=>assert.throws(()=>check({position:2,sourceSha:b,previousReceipt:receipt})));
test('reject missing or blocked predecessor',()=>{for(const r of [null,{...receipt,status:'blocked'},{...receipt,position:2},{...receipt,staging:{state:'pending',sha:a}}])assert.throws(()=>check({position:2,sourceSha:a,previousReceipt:r}));});
