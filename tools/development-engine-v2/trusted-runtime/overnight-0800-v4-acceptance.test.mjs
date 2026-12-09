import assert from 'node:assert/strict';
import {test} from 'node:test';
import {pilotCandidateDigest} from './pilot-ci-adapter.mjs';
import {overnightV4Envelope,readOvernightV4BrowserReceipt} from './overnight-0800-browser-receipt.mjs';

test('v4 accepts only the exact v4 request, context, and independent run',async()=>{
 const base='94ec26a7f0536afd42c9a94df73162225de783b5',commit='a'.repeat(40);
 const candidate={'src/admin/admin.css':'isolated test value'};
 const digest=await pilotCandidateDigest(candidate);
 const status={context:'alpha-v2/overnight-v4-candidate',state:'success',
  creator:{login:'github-actions[bot]'},description:'Overnight v4 batch 0800 assignment 8018 position 1 passed',
  target_url:'https://github.com/AlphaActivities/aksarbenlocksmiths/actions/runs/123'};
 const run={id:123,head_sha:commit,head_branch:'dev/development-engine-v2-results',event:'push',
  path:'.github/workflows/alpha-v2-overnight-v4-browser.yml',status:'completed',conclusion:'success',
  repository:{full_name:'AlphaActivities/aksarbenlocksmiths'}};
 const envelope=overnightV4Envelope({base,digest,candidate});
 const read=({statusPatch={},runPatch={},envelopePatch={}}={})=>
  readOvernightV4BrowserReceipt({candidate:{base,digest},commit,request:async path=>{
   if(path.includes('/statuses?'))return [{...status,...statusPatch}];
   if(path.endsWith('/actions/runs/123'))return {...run,...runPatch};
   assert(path.endsWith('/qa/overnight-v4-candidate.json?ref='+commit));
   return {type:'file',encoding:'base64',content:Buffer.from(JSON.stringify({...envelope,...envelopePatch})).toString('base64')};
  }});
 assert.equal((await read()).receipt.runId,123);
 assert.deepEqual(await read({statusPatch:{context:'alpha-v2/overnight-v3-candidate'}}),{state:'pending'});
 await assert.rejects(read({runPatch:{path:'.github/workflows/alpha-v2-overnight-browser.yml'}}),/identity mismatch/);
 await assert.rejects(read({envelopePatch:{manifestDigest:'a'.repeat(64)}}),/differs/);
});
