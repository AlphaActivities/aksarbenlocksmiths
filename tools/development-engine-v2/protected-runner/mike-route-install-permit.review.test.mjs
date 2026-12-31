import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { makeFixtureCore, composeFixturePackage, verifyFixtureInstall } from './mike-route-install-permit.review.mjs';
const source=readFileSync(new URL('../command-center/mike-github-route-dormant-install.review.sql',import.meta.url));
const now=Date.now(), core=makeFixtureCore(randomBytes(32).toString('hex'),now-1000,now+300000);
const {privateKey,publicKey}=generateKeyPairSync('ed25519');
const pem=publicKey.export({type:'spki',format:'pem'});
const pin=createHash('sha256').update(publicKey.export({type:'spki',format:'der'})).digest('hex');
const pkg=composeFixturePackage(source,core);
const signed=(c=core,p=pkg.packageSha256)=>({core:c,packageSha256:p,signature:sign(null,Buffer.from(JSON.stringify({core:c,packageSha256:p})),privateKey).toString('base64')});
const config={source,envelope:signed(),trustedPublicKey:pem,trustedKeySha256:pin,now};
if(process.argv[2]==='--emit-fixture' && process.argv[3]) {
  const verified=verifyFixtureInstall(config);
  writeFileSync(process.argv[3],verified.sql,{mode:0o600,flag:'wx'});
  writeFileSync(process.argv[3]+'.receipt',verified.permitId+' '+verified.manifestDigest+' '+verified.packageSha256+'\n',{mode:0o600,flag:'wx'});
} else {
  test('valid separate fixture scope, exact source and receipt before commit',()=>{
    const r=verifyFixtureInstall(config);
    assert.equal(r.fixtureOnly,true); assert.equal(r.liveAuthority,false);
    assert.equal(r.packageSha256,pkg.packageSha256);
    assert.ok(r.sql.indexOf('LOCK TABLE')<r.sql.indexOf('CREATE ROLE mike_route_owner'));
    assert.ok(r.sql.indexOf('INSERT INTO engine_v2_mike_github_route.fixture_install_receipt')<r.sql.indexOf('COMMIT;'));
    assert.ok(r.sql.includes('EXCEPT ALL')); assert.ok(!/DO \$(?!\$)/.test(r.sql)); assert.ok(!/END \$;/.test(r.sql)); assert.ok(r.sql.includes(r.manifestDigest));
  });
  for(const [name,change] of [
    ['altered source',{source:Buffer.concat([source,Buffer.from(' ')])}],
    ['wrong key pin',{trustedKeySha256:'0'.repeat(64)}],
    ['wrong independent key',{trustedPublicKey:generateKeyPairSync('ed25519').publicKey.export({type:'spki',format:'pem'})}],
    ['expired',{now:core.expiresAt}],
    ['future',{now:core.issuedAt-1}],
    ['tampered signature',{envelope:{...signed(),signature:Buffer.alloc(64).toString('base64')}}],
    ['signed wrong package',{envelope:signed(core,'0'.repeat(64))}],
    ['signed upload scope',{envelope:signed({...core,scope:'upload-inactive-candidate'})}],
    ['signed execution scope',{envelope:signed({...core,scope:'execute-8019'})}],
    ['signed different assignment',{envelope:signed({...core,assignment:'8020'})}],
    ['signed different commit',{envelope:signed({...core,reviewCommit:'0'.repeat(40)})}],
    ['signed old permit',{envelope:signed({...core,permitId:'synthetic-old-consumed'})}],
    ['signed excessive lifetime',{envelope:signed({...core,expiresAt:now+900000})}],
    ['signed extra field',{envelope:signed({...core,liveAuthority:true})}]
  ]) test(name,()=>assert.throws(()=>verifyFixtureInstall({...config,...change})));
}
