import test from 'node:test';
import assert from 'node:assert/strict';
import {makeMikeReadOnlyEvidence} from './mike-evidence-read-only.mjs';
test('reads only approved evidence with isolated credential',async()=>{
 const read=makeMikeReadOnlyEvidence({token:'fixture',fetcher:async(url,opts)=>{
 assert.equal(url,'https://api.github.com/repos/AlphaActivities/aksarbenlocksmiths/actions/runs/123');
 assert.equal(opts.method,'GET');assert.equal(opts.redirect,'error');assert.equal(opts.headers.Authorization,'Bearer fixture');
 return {ok:true,json:async()=>({id:123})};
 }});assert.deepEqual(await read('/repos/AlphaActivities/aksarbenlocksmiths/actions/runs/123'),{id:123});
});
test('rejects unrelated paths before network access',async()=>{
 const read=makeMikeReadOnlyEvidence({token:'fixture',fetcher:()=>assert.fail('network access')});
 for(const path of ['/repos/other/repo/actions/runs/123','/repos/AlphaActivities/aksarbenlocksmiths/git/refs/heads/main','https://evil.invalid','/repos/AlphaActivities/aksarbenlocksmiths/actions/runs/123/../456']) await assert.rejects(read(path),/outside reviewed scope/);
});
test('fails closed on missing credential or denied request',async()=>{
 assert.throws(()=>makeMikeReadOnlyEvidence({}),/credential missing/);
 const read=makeMikeReadOnlyEvidence({token:'fixture',fetcher:async()=>({ok:false,status:403})});
 await assert.rejects(read('/repos/AlphaActivities/aksarbenlocksmiths/actions/runs/123'),/403/);
});
