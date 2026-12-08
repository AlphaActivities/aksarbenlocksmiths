import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyOvernightFailure} from './overnight-retry-decision.mjs';
const now=Date.parse('2026-12-09T05:00:00Z'),windowEnd=now+3600000;
test('transient network failure schedules a bounded durable retry',()=>{
 assert.deepEqual(classifyOvernightFailure({code:'network-timeout',attempts:1,now,windowEnd}),
  {action:'retry-later',code:'network-timeout',retryAfter:now+60000});
 assert.equal(classifyOvernightFailure({code:'temporary-github-rate-limit',attempts:2,now,windowEnd}).retryAfter,now+120000);
});
test('security, evidence and source failures never trigger unattended retry',()=>{
 for(const code of ['signature-rejected','grant-revoked','authorization-missing',
 'production-write-attempt','insufficient-budget','source-drift','unsafe-candidate',
 'browser-acceptance-failed','database-receipt-mismatch','unknown'])
  assert.deepEqual(classifyOvernightFailure({code,attempts:1,now,windowEnd}),
   {action:'block',reason:code});
});
test('unrecognized and expired failures fail closed',()=>{
 for(const args of [
  {code:'new-unverified-error',attempts:1,now,windowEnd},
  {code:'network-timeout',attempts:1,now,windowEnd:now+1000},
  {code:'network-timeout',attempts:3,now,windowEnd}
 ]){
  assert.equal(classifyOvernightFailure(args).action,'block');
 }
});
