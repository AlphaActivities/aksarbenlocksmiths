import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {createSignedApprovalLookup} from './signed-approval-entry.mjs';
const {publicKey,privateKey}=generateKeyPairSync('ed25519');
const repository='AlphaActivities/aksarbenlocksmiths',commit='a'.repeat(40);
function entry(batchId='907'){
 return {version:1,repository,batchId,commit,signature:sign(null,Buffer.from(JSON.stringify(['alpha-v2-approval',1,repository,batchId,commit])),privateKey).toString('base64')};
}
test('signed registry recognizes newly added approvals without rebuilding',async()=>{
 const entries=new Map();
 const read=createSignedApprovalLookup({readEntry:async id=>entries.get(id),publicKey,repository});
 assert.equal(await read('907'),undefined);
 entries.set('907',entry());
 assert.equal(await read('907'),commit);
});
test('rejects tampered revision, repository, batch and forged signer',async()=>{
 const good=entry();
 for(const bad of [{...good,commit:'b'.repeat(40)},{...good,repository:'other/repo'},{...good,batchId:'908'},{...good,signature:Buffer.alloc(64).toString('base64')}]) {
  const read=createSignedApprovalLookup({readEntry:async()=>bad,publicKey,repository});
  await assert.rejects(read('907'),/Invalid/);
 }
});
