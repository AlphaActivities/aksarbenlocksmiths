import test from 'node:test';
import assert from 'node:assert/strict';
import {makeMikeGitHubProviders} from './mike-evidence-github-providers.mjs';
test('disabled runtime does not access credentials',()=>{
 const env={get MIKE_EVIDENCE_GITHUB_READ_TOKEN(){assert.fail('credential access')}};
 assert.throws(()=>makeMikeGitHubProviders(env),/disabled/);
});
test('enabled runtime requires separate evidence credential',()=>{
 assert.throws(()=>makeMikeGitHubProviders({ALPHA_V2_MIKE_EVIDENCE_ENABLED:'1'}),/credential missing/);
});
test('deployment app cannot be reused for evidence',()=>{
 assert.throws(()=>makeMikeGitHubProviders({ALPHA_V2_MIKE_EVIDENCE_ENABLED:'1',GITHUB_APP_ID:'2',MIKE_EVIDENCE_GITHUB_APP_ID:'2',MIKE_EVIDENCE_GITHUB_INSTALLATION_ID:'3',MIKE_EVIDENCE_GITHUB_PRIVATE_KEY:'unused'}),/Separate evidence app configuration required/);
});
test('ambiguous credentials fail closed',()=>{
 assert.throws(()=>makeMikeGitHubProviders({ALPHA_V2_MIKE_EVIDENCE_ENABLED:'1',MIKE_EVIDENCE_GITHUB_READ_TOKEN:'fixture',MIKE_EVIDENCE_GITHUB_APP_ID:'3'}),/Ambiguous/);
});
test('installed token reads only scoped evidence',async()=>{
 const provider=makeMikeGitHubProviders({ALPHA_V2_MIKE_EVIDENCE_ENABLED:'1',MIKE_EVIDENCE_GITHUB_READ_TOKEN:'fixture'},{fetcher:async(url,options)=>{
 assert.equal(url,'https://api.github.com/repos/AlphaActivities/aksarbenlocksmiths/actions/runs/123');
 assert.equal(options.method,'GET');
 assert.equal(options.headers.Authorization,'Bearer fixture');
 return {ok:true,json:async()=>({id:123})};
 }});
 assert.deepEqual(await provider.request('/repos/AlphaActivities/aksarbenlocksmiths/actions/runs/123'),{id:123});
 await assert.rejects(provider.request('/repos/AlphaActivities/aksarbenlocksmiths/git/refs/heads/main',{method:'PATCH',body:{}}),/outside/);
});
