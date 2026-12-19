import test from 'node:test';
import assert from 'node:assert/strict';
import {makeAdmittedMikeRecovery} from './mike-recovery-admitted.review.mjs';
const input={assignmentId:'8019',originalInstance:'original',originalManifest:'a'.repeat(64),grantDigest:'b'.repeat(64)};
function fixture(){
 const calls=[]; const instanceId='alpha-v2-recovery-8019-'+input.grantDigest;
 let created=false;
 const deps={
 verifyAuthorization:async()=>{calls.push('auth')},
 estimate:async()=>({databaseBytes:1,storageBytes:1,requests:1,workflowSteps:1,browserMs:1}),
 reserve:async()=>{calls.push('reserve');return true},
 claim:async()=>{calls.push('claim');return {assignmentId:'8019',instanceId,state:'claimed'}},
 lookup:async()=>created?{status:'found',instanceId,assignmentId:'8019',grantDigest:input.grantDigest}:{status:'not_found'},
 consumeIntent:async()=>({instanceId,grantDigest:input.grantDigest,acquired:true}),
 createUnique:async()=>{calls.push('create');created=true},
 confirm:async()=>({state:'launched'})
 };return {deps,calls};
}
test('reserve before claim and launch',async()=>{const {deps,calls}=fixture();assert.equal((await makeAdmittedMikeRecovery(deps)(input)).state,'launched');assert.ok(calls.indexOf('reserve')<calls.indexOf('claim'));assert.ok(calls.indexOf('claim')<calls.indexOf('create'));});
test('denied capacity never claims',async()=>{const {deps,calls}=fixture();deps.reserve=async()=>false;await assert.rejects(makeAdmittedMikeRecovery(deps)(input),/capacity unavailable/);assert.ok(!calls.includes('claim'));});
test('revocation after reservation prevents claim',async()=>{const {deps,calls}=fixture();deps.reserve=async()=>{deps.verifyAuthorization=async()=>{throw Error('revoked')};return true};await assert.rejects(makeAdmittedMikeRecovery(deps)(input),/revoked/);assert.ok(!calls.includes('claim'));});
test('invalid identity never reserves',async()=>{const {deps,calls}=fixture();await assert.rejects(makeAdmittedMikeRecovery(deps)({...input,assignmentId:'8020'}),/Invalid recovery identity/);assert.equal(calls.length,0);});
test('missing reservation fails closed',()=>{const {deps}=fixture();delete deps.reserve;assert.throws(()=>makeAdmittedMikeRecovery(deps),/Missing recovery port/);});
