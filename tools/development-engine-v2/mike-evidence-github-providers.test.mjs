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
