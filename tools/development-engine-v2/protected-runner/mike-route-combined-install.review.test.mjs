import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {makeCombinedFixtureCore,composeCombinedFixture,verifyCombinedFixture} from './mike-route-combined-install.review.mjs';
const read=n=>readFileSync(new URL('../command-center/'+n,import.meta.url));
const sources={dormant:read('mike-github-route-dormant-install.review.sql'),identity:read('mike-github-route-storage-authority-core.review.sql'),policies:read('mike-github-route-storage-authority-policies.review.sql')};
const now=Date.now(),core=makeCombinedFixtureCore(randomBytes(32).toString('hex'),now-1000,now+300000);
const {privateKey,publicKey}=generateKeyPairSync('ed25519');
const trustedPublicKey=publicKey.export({format:'pem',type:'spki'}),trustedKeySha256=createHash('sha256').update(publicKey.export({format:'der',type:'spki'})).digest('hex');
const pkg=composeCombinedFixture(sources,core);
const signed=(c=core,p=pkg.packageSha256)=>({core:c,packageSha256:p,signature:sign(null,Buffer.from(JSON.stringify({core:c,packageSha256:p})),privateKey).toString('base64')});
const config={sources,envelope:signed(),trustedPublicKey,trustedKeySha256,now};
if(process.argv[2]==='--emit-fixture'&&process.argv[3]){
 const x=verifyCombinedFixture(config);writeFileSync(process.argv[3],x.sql,{mode:0o600,flag:'wx'});
 writeFileSync(process.argv[3]+'.receipt',[core.permitId,x.manifestDigest,x.packageSha256].join(' ')+'\n',{mode:0o600,flag:'wx'});
}else{
 test('single source-pinned transaction including companion, policy, receipt and final revocation',()=>{
  const x=verifyCombinedFixture(config);assert.equal(x.fixtureOnly,true);assert.equal(x.liveAuthority,false);
  assert.equal((x.sql.match(/^BEGIN;$/gm)||[]).length,1);assert.equal((x.sql.match(/^COMMIT;$/gm)||[]).length,1);
  assert.ok(x.sql.indexOf('LOCK TABLE')<x.sql.indexOf('CREATE ROLE mike_route_owner'));
  assert.ok(x.sql.indexOf('storage_identity(')<x.sql.indexOf('CREATE POLICY mike_route_create'));
  assert.ok(x.sql.indexOf('INSERT INTO engine_v2_mike_github_route.combined_install_receipt')<x.sql.indexOf('COMMIT;'));
  assert.ok(x.sql.indexOf('REVOKE USAGE ON SCHEMA engine_v2_mike_github_route FROM SESSION_USER')<x.sql.indexOf('COMMIT;'));
  assert.ok(!x.sql.includes('CREATE TABLE engine_v2_mike_github_route.fixture_install_receipt('));
  assert.ok(!/DO \$(?!\$)|END \$;/.test(x.sql));assert.equal(x.managedProviderGuardTested,false);
 });
 for(const k of Object.keys(sources))test('reject modified '+k,()=>assert.throws(()=>verifyCombinedFixture({...config,sources:{...sources,[k]:Buffer.concat([sources[k],Buffer.from(' ')])}})));
 for(const [name,chg] of [
 ['expired',{now:core.expiresAt}],['future',{now:core.issuedAt-1}],['wrong key pin',{trustedKeySha256:'0'.repeat(64)}],
 ['wrong scope',{envelope:signed({...core,scope:'fixture-install-disabled-8019'})}],
 ['live scope',{envelope:signed({...core,scope:'install-live'})}],
 ['upload',{envelope:signed({...core,scope:'upload-inactive-candidate'})}],
 ['execution',{envelope:signed({...core,scope:'execute-8019'})}],
 ['wrong assignment',{envelope:signed({...core,assignment:'8020'})}],
 ['wrong base',{envelope:signed({...core,reviewedBase:'0'.repeat(40)})}],
 ['wrong package',{envelope:signed(core,'0'.repeat(64))}],
 ['wrong signature',{envelope:{...signed(),signature:Buffer.alloc(64).toString('base64')}}],
 ['extra field',{envelope:signed({...core,liveAuthority:true})}],
 ['prior permit',{envelope:signed({...core,permitId:'synthetic-old-consumed'})}],
 ['wrong digest',{envelope:signed({...core,sourceDigests:{...core.sourceDigests,identity:'0'.repeat(64)}})}]
 ])test(name,()=>assert.throws(()=>verifyCombinedFixture({...config,...chg})));
}
