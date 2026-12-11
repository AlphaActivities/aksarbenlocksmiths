import test from 'node:test';
import assert from 'node:assert/strict';
import {makeMikeGitHubProviders} from './mike-evidence-github-providers.mjs';
test('disabled runtime does not access credentials',()=>{
 const env={get MIKE_EVIDENCE_GITHUB_PRIVATE_KEY(){assert.fail('credential access')}};
 assert.throws(()=>makeMikeGitHubProviders(env),/disabled/);
});
test('enabled runtime requires separate evidence app',()=>{
 assert.throws(()=>makeMikeGitHubProviders({ALPHA_V2_MIKE_EVIDENCE_ENABLED:'1'}),/Separate evidence app configuration required/);
});
test('deployment app cannot be reused for evidence',()=>{
 assert.throws(()=>makeMikeGitHubProviders({ALPHA_V2_MIKE_EVIDENCE_ENABLED:'1',GITHUB_APP_ID:'2',MIKE_EVIDENCE_GITHUB_APP_ID:'2',MIKE_EVIDENCE_GITHUB_INSTALLATION_ID:'3',MIKE_EVIDENCE_GITHUB_PRIVATE_KEY:'unused'}),/Separate evidence app configuration required/);
});
