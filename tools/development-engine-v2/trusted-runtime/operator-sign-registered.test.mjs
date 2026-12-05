import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {createRegisteredApprovalSigner} from './operator-sign-registered.mjs';
import {createSignedApprovalLookup} from './signed-approval-entry.mjs';
test('registered approval signs and independently verifies; tampering fails',async()=>{
 const {privateKey,publicKey}=generateKeyPairSync('ed25519');
 const commit='a'.repeat(40);
 const sign=createRegisteredApprovalSigner({readRegisteredCommit:async()=>commit,readPrivateKey:async()=>privateKey});
 const entry=await sign('907');
 const lookup=createSignedApprovalLookup({readEntry:async()=>entry,publicKey,repository:'AlphaActivities/aksarbenlocksmiths'});
 assert.equal(await lookup('907'),commit);
 entry.commit='b'.repeat(40);
 await assert.rejects(lookup('907'),/signature/);
});
test('unregistered or invalid batch never accesses private key',async()=>{
 let reads=0;
 const sign=createRegisteredApprovalSigner({readRegisteredCommit:async()=>undefined,readPrivateKey:async()=>{reads++;throw Error('unexpected key access')}});
 await assert.rejects(sign('907'),/not registered/);
 await assert.rejects(sign('invalid'),/Invalid batch/);
 assert.equal(reads,0);
});
