import test from 'node:test';
import assert from 'node:assert/strict';
import {makeMikeActiveWorker} from './mike-evidence-cloudflare-deployment.mjs';
const env={ALPHA_V2_MIKE_EVIDENCE_ENABLED:'1',ALPHA_CLOUDFLARE_ACCOUNT:'ea4a4dad50a39fabf0db657c6788f924',MIKE_EVIDENCE_DEPLOYMENT_READ_TOKEN:'fixture'};
const version='299e989c-7101-4cc1-821a-489c1d0f9954';
const worker='aksarben-admin-review';
const response=versions=>({ok:true,json:async()=>({success:true,result:{deployments:[{versions}]}})});
test('disabled or wrong account fails closed',()=>{
 assert.throws(()=>makeMikeActiveWorker({...env,ALPHA_V2_MIKE_EVIDENCE_ENABLED:'0'}),/disabled/);
 assert.throws(()=>makeMikeActiveWorker({...env,ALPHA_CLOUDFLARE_ACCOUNT:'other'}),/identity/);
 assert.throws(()=>makeMikeActiveWorker({...env,MIKE_EVIDENCE_DEPLOYMENT_READ_TOKEN:undefined,CLOUDFLARE_API_TOKEN:'legacy-unused'}),/identity/);
});
test('only scoped GET with redirect rejection',async()=>{
 let calls=0;
 const read=makeMikeActiveWorker(env,async(url,options)=>{
  calls++; assert.equal(url,'https://api.cloudflare.com/client/v4/accounts/'+env.ALPHA_CLOUDFLARE_ACCOUNT+'/workers/scripts/'+worker+'/deployments');
  assert.equal(options.method,'GET'); assert.equal(options.redirect,'error');
  assert.equal(options.headers.Authorization,'Bearer fixture');
  return response([{version_id:version,percentage:100}]);
 });
 await assert.rejects(read('production'),/scope/); assert.equal(calls,0);
 assert.deepEqual(await read(worker),{version,percentage:100});
});
test('rejects partial, ambiguous and malformed deployment',async()=>{
 for(const versions of [[],[{version_id:version,percentage:50}],[{version_id:version,percentage:100},{version_id:version,percentage:0}],[{version_id:'invalid',percentage:100}]]){
  assert.equal(await makeMikeActiveWorker(env,async()=>response(versions))(worker),null);
 }
});
test('API failures are not accepted',async()=>{
 await assert.rejects(makeMikeActiveWorker(env,async()=>({ok:false,status:403}))(worker),/403/);
 await assert.rejects(makeMikeActiveWorker(env,async()=>({ok:true,json:async()=>({success:false})}))(worker),/unverified/);
});
