import test from 'node:test';
import assert from 'node:assert/strict';
import {makeMikeEvidenceProviderFactory} from './mike-evidence-provider-factory.mjs';
test('disabled factory never initializes runtime',async()=>{
 let calls=0;
 const factory=makeMikeEvidenceProviderFactory(async()=>{calls++;});
 await assert.rejects(factory({}),/disabled/);
 assert.equal(calls,0);
});
test('requires runtime factory',()=>{
 assert.throws(()=>makeMikeEvidenceProviderFactory(null),/factory required/);
});
test('combines scoped GitHub and version-bound assets',async()=>{
 const factory=makeMikeEvidenceProviderFactory(async()=>({marker:'runtime',createClient:()=>{throw Error('not used');}}));
 const providers=await factory({ALPHA_V2_MIKE_EVIDENCE_ENABLED:'1',MIKE_EVIDENCE_GITHUB_READ_TOKEN:'fixture-token',ALPHA_CLOUDFLARE_ACCOUNT:'ea4a4dad50a39fabf0db657c6788f924',MIKE_EVIDENCE_DEPLOYMENT_READ_TOKEN:'fixture-cloudflare-token',ALPHA_VISUAL_ASSETS:{readIdentity:async()=>({scope:'private-admin-visual-assets',version:'v1'}),readAsset:async()=>{throw Error('not used');}}});
 assert.equal(providers.marker,'runtime');
 assert.equal(typeof providers.readActiveWorker,'function');
 assert.equal(typeof providers.checkPrivateAccess,'function');
 assert.equal(typeof providers.predecessorStorage.get,'function');
 assert.equal(typeof providers.request,'function');
 assert.equal(typeof providers.verifyPrivateStagingGuards,'function');
 const assets=await providers.openVersionAssets({commit:'a'.repeat(40),version:'v1'});
 assert.equal(assets.version,'v1');
});
