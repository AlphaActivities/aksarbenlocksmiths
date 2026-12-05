import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {signApprovalEntry} from './approval-signing.mjs';
import {createSignedApprovalLookup} from './signed-approval-entry.mjs';
const {privateKey,publicKey}=generateKeyPairSync('ed25519');
const identity={repository:'AlphaActivities/aksarbenlocksmiths',batchId:'907',commit:'a'.repeat(40)};
test('operator signature is accepted by independent verifier',async()=>{
 const entry=signApprovalEntry(identity,privateKey);
 const read=createSignedApprovalLookup({readEntry:async()=>entry,publicKey,repository:identity.repository});
 assert.equal(await read(identity.batchId),identity.commit);
});
test('operator rejects mutable revision and wrong repository',()=>{
 assert.throws(()=>signApprovalEntry({...identity,commit:'main'},privateKey));
 assert.throws(()=>signApprovalEntry({...identity,repository:'other/repo'},privateKey));
 assert.throws(()=>signApprovalEntry(identity,publicKey));
});
