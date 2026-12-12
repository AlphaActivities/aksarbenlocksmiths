import test from 'node:test';
import assert from 'node:assert/strict';
import {makeMikeActiveWorkerReader} from './mike-evidence-active-worker.mjs';
const version='299e989c-7101-4cc1-821a-489c1d0f9954';
const config={accountId:'a'.repeat(32),token:'fixture'};
const response=versions=>({ok:true,json:async()=>({success:true,result:{deployments:[{versions}]}})});
test('reads only Mike staging with GET',async()=>{
 const read=makeMikeActiveWorkerReader({...config,fetcher:async(url,options)=>{
 assert.equal(url,'https://api.cloudflare.com/client/v4/accounts/'+config.accountId+'/workers/scripts/aksarben-admin-review/deployments');
 assert.equal(options.method,'GET');assert.equal(options.redirect,'error');
 return response([{version_id:version,percentage:100}]);}});
 assert.deepEqual(await read('aksarben-admin-review'),{version,percentage:100});
 await assert.rejects(read('production'),/outside/);
});
test('rejects partial, ambiguous and invalid deployments',async()=>{
 for(const versions of [[],[{version_id:version,percentage:50}],[{version_id:version,percentage:100},{version_id:version,percentage:0}],[{version_id:'invalid',percentage:100}]]){
 const read=makeMikeActiveWorkerReader({...config,fetcher:async()=>response(versions)});
 assert.equal(await read('aksarben-admin-review'),null);
 }
});
test('rejects missing credentials and API failures',async()=>{
 assert.throws(()=>makeMikeActiveWorkerReader({...config,token:''}));
 const read=makeMikeActiveWorkerReader({...config,fetcher:async()=>({ok:false,status:403})});
 await assert.rejects(read('aksarben-admin-review'),/403/);
});
