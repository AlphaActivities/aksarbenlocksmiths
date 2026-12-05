import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createSignedReusableApprovalReader} from './signed-reusable-approval.mjs';
const {publicKey,privateKey}=generateKeyPairSync('ed25519');
const repository='AlphaActivities/aksarbenlocksmiths';
const fixture=JSON.parse(readFileSync(new URL('../requests/batch-906-approval.json',import.meta.url)));
test('independent consumers resolve same newly signed batch and exact revision',async()=>{
 const entries=new Map(),commit='a'.repeat(40),batchId='907';
 const config={repository,publicKey,readEntry:async id=>entries.get(id),readFileAtCommit:async req=>({commit:req.commit,manifest:{...fixture,batchId}})};
 const runtime=createSignedReusableApprovalReader(config),browser=createSignedReusableApprovalReader(config);
 await assert.rejects(runtime(batchId),/not registered/);
 entries.set(batchId,{version:1,repository,batchId,commit,signature:sign(null,Buffer.from(JSON.stringify(['alpha-v2-approval',1,repository,batchId,commit])),privateKey).toString('base64')});
 assert.deepEqual(await runtime(batchId),await browser(batchId));
 entries.set(batchId,{...entries.get(batchId),commit:'b'.repeat(40)});
 await assert.rejects(runtime(batchId),/Invalid approval signature/);
 await assert.rejects(browser(batchId),/Invalid approval signature/);
});
