import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createPinnedApprovalReader} from './pinned-approval-reader.mjs';
const manifest=JSON.parse(readFileSync(new URL('../requests/batch-902-approval.json',import.meta.url)));
const commit='a'.repeat(40);
test('reader uses only independently registered immutable commit and exact path',async()=>{
 const read=createPinnedApprovalReader({'902':commit},async args=>{
  assert.deepEqual(args,{commit,path:'tools/development-engine-v2/requests/batch-902-approval.json'});
  return {commit,manifest};
 });
 assert.deepEqual(await read('902'),{commit,manifest});
});
test('unknown batch and mutable revision never reach file reader',async()=>{
 const read=createPinnedApprovalReader({'902':'main'},async()=>{throw Error('Unexpected read')});
 await assert.rejects(read('902'),/not registered/);
 await assert.rejects(read('906'),/not registered/);
});
test('wrong manifest identity and invalid manifest fail closed',async()=>{
 await assert.rejects(createPinnedApprovalReader({'902':commit},async()=>({commit,manifest:{...manifest,batchId:'906'}}))('902'),/batch mismatch/);
 await assert.rejects(createPinnedApprovalReader({'902':commit},async()=>({commit,manifest:{...manifest,tasks:[]}}))('902'));
});
test('registry snapshot cannot be changed by caller after initialization',async()=>{
 const registry={'902':commit};
 const read=createPinnedApprovalReader(registry,async args=>{assert.equal(args.commit,commit);return {commit,manifest}});
 registry['902']='b'.repeat(40);
 assert.equal((await read('902')).commit,commit);
});

test('reader rejects mismatched independently reported revision',async()=>{
 const read=createPinnedApprovalReader({'902':commit},async()=>({commit:'b'.repeat(40),manifest}));
 await assert.rejects(read('902'),/Approval revision mismatch/);
});
