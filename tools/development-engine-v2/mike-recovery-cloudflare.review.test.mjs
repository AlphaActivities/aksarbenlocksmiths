import test from 'node:test';
import assert from 'node:assert/strict';
import {recoveryCloudflare} from './mike-recovery-cloudflare.review.mjs';
const grantDigest='a'.repeat(64);
const id='alpha-v2-recovery-8019-'+grantDigest;
const input={assignmentId:'8019',grantDigest,originalInstance:'original',originalManifest:'b'.repeat(64)};
function setup(status,body,authorize=async()=>{}) {
 const calls=[];
 const port=recoveryCloudflare({accountId:'c'.repeat(32),verifyAuthorization:authorize,fetchAuthenticated:async(url,options)=>{calls.push({url,options});return new Response(JSON.stringify(body),{status});}});
 return {port,calls};
}
test('explicit missing instance',async()=>{const {port}=setup(404,{errors:[{code:10400}]});assert.deepEqual(await port.lookup(id),{status:'not_found'});});
test('unrelated 404 fails closed',async()=>{await assert.rejects(setup(404,{errors:[{code:1}]}).port.lookup(id));});
test('provider identity mismatch rejected',async()=>{await assert.rejects(setup(200,{success:true,result:{params:{assignmentId:'8020',grantDigest}}}).port.lookup(id));});
test('matching simulated provider identity',async()=>{assert.equal((await setup(200,{success:true,result:{params:input}}).port.lookup(id)).instanceId,id);});
test('expired authorization prevents create',async()=>{const {port,calls}=setup(200,{success:true},async()=>{throw Error('expired');});await assert.rejects(port.createUnique(id,input),/expired/);assert.equal(calls.length,0);});
test('invalid assignment prevents create',async()=>{const {port,calls}=setup(200,{success:true});await assert.rejects(port.createUnique(id,{...input,assignmentId:'8020'}));assert.equal(calls.length,0);});
test('ambiguous create response fails without internal retry',async()=>{const {port,calls}=setup(503,{success:false});await assert.rejects(port.createUnique(id,input));assert.equal(calls.length,1);});
test('create uses deterministic identity',async()=>{const {port,calls}=setup(200,{success:true});await port.createUnique(id,input);assert.equal(JSON.parse(calls[0].options.body).instance_id,id);});
