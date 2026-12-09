import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import registration from './requests/overnight-0800-v4-registration.review.json' with {type:'json'};
const signer='AlphaActivities/alpha-v2-independent-signer';
const source='94ec26a7f0536afd42c9a94df73162225de783b5';
const worker='85c2897e-33e2-40ca-900c-b820b4cdaa9c';
const digest='78851cb53b64ae7093ffbac11a244028621caea358011f0b9e5f22992485e5b9';
test('unsigned replacement proposal is exact one-file one-task 8018 and not activated',()=>{
 assert.equal(registration.status,'review-only-not-approved-not-registered');
 assert.equal(registration.approvalCommit,null);
 assert.equal(registration.enabled,false);
 assert.equal(registration.hasReceipt,false);
 assert.equal(registration.assignmentId,'8018');
 assert.equal(registration.sourceCommit,source);
 assert.equal(registration.sourceWorkerVersion,worker);
 assert.equal(registration.manifestDigest,digest);
 assert.equal(registration.signerRepository,signer);
 assert.deepEqual(registration.allowedPaths,['src/admin/admin.css']);
 assert.deepEqual(registration.execution.edits,[{
  path:'src/admin/admin.css',
  before:'  border-inline-start: 3px solid var(--queue-accent);',
  after:'  border-inline-start: 5px solid var(--queue-accent);'
 }]);
 assert.equal(registration.verificationMethod,'private-worker-service-assets-v1');
 assert.equal(registration.dataSource,'synthetic-queue');
 assert.equal(registration.productionAllowed,false);
 assert.equal(registration.additionalSpend,0);
 assert.equal(registration.requiresProtectedSignerApproval,true);
});
test('exact v4 signer and executor source pins agree before any registration write',()=>{
 const src=readFileSync(new URL('./trusted-runtime/overnight-0800-v4-verifier.mjs',import.meta.url),'utf8');
 assert(src.includes("const PIN_SOURCE='"+source+"'"));
 assert(src.includes("const PIN_VERSION='"+worker+"'"));
 assert(src.includes("const PIN_DIGEST='"+digest+"'"));
 assert(src.includes("registered.manifestDigest!==PIN_DIGEST"));
 assert(src.includes("g.manifestDigest!==registered.manifestDigest"));
});
