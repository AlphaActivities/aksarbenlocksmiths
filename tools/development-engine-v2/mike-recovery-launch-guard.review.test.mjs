import test from 'node:test';
import assert from 'node:assert/strict';
import {launchOnce} from './mike-recovery-launch-guard.review.mjs';
const grantDigest='a'.repeat(64),instanceId='alpha-v2-recovery-8019-'+grantDigest,input={assignmentId:'8019',grantDigest};
function fixture(){let used=false,creates=0,found=false;return {count:()=>creates,consumeIntent:async()=>({acquired:!used&&(used=true),instanceId,grantDigest}),verifyAuthorization:async()=>{},createUnique:async()=>{creates++;found=true},lookup:async()=>found?{status:'found',instanceId,assignmentId:'8019',grantDigest}:{status:'not_found'}}}
test('successful retry never creates twice',async()=>{const d=fixture();await launchOnce({instanceId,input},d);await launchOnce({instanceId,input},d);assert.equal(d.count(),1)});
test('ambiguous missing instance never retries create',async()=>{const d=fixture();let calls=0;d.createUnique=async()=>{calls++;throw Error('timeout')};await assert.rejects(launchOnce({instanceId,input},d));await assert.rejects(launchOnce({instanceId,input},d));assert.equal(calls,1)});
test('concurrent requests consume one permit',async()=>{const d=fixture();await Promise.allSettled([launchOnce({instanceId,input},d),launchOnce({instanceId,input},d)]);assert.equal(d.count(),1)});
test('denied authorization never creates',async()=>{const d=fixture();d.verifyAuthorization=async()=>{throw Error('expired')};await assert.rejects(launchOnce({instanceId,input},d));assert.equal(d.count(),0)});
test('wrong provider identity rejected',async()=>{const d=fixture();d.lookup=async()=>({status:'found',instanceId,assignmentId:'8020',grantDigest});await assert.rejects(launchOnce({instanceId,input},d))});
