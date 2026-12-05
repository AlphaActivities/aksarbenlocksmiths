import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createReusableApprovalReader} from './reusable-approval-reader.mjs';
const fixture=JSON.parse(readFileSync(new URL('../requests/batch-906-approval.json',import.meta.url)));
const a='a'.repeat(40),b='b'.repeat(40);
test('same reader resolves newly authorized batches without rebuild',async()=>{
 const registry=new Map([['906',a]]);
 const read=createReusableApprovalReader({readRegisteredCommit:async id=>registry.get(id),readFileAtCommit:async ({commit,path})=>({commit,manifest:{...fixture,batchId:path.match(/batch-(\d+)-approval/)[1]}})});
 assert.equal((await read('906')).commit,a);
 await assert.rejects(read('907'),/not registered/);
 registry.set('907',b);
 assert.equal((await read('907')).commit,b);
});
test('invalid batch and mutable revision fail before source read',async()=>{
 const read=createReusableApprovalReader({readRegisteredCommit:async()=> 'main',readFileAtCommit:async()=>{throw Error('unexpected source read')}});
 await assert.rejects(read('../906'),/Invalid batch ID/);
 await assert.rejects(read('906'),/not registered/);
});
test('registry outage fails closed',async()=>{
 const read=createReusableApprovalReader({readRegisteredCommit:async()=>{throw Error('registry unavailable')},readFileAtCommit:async()=>{throw Error('unexpected source read')}});
 await assert.rejects(read('906'),/registry unavailable/);
});
