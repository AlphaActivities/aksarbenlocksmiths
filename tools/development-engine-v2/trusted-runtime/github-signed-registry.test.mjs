import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {signApprovalEntry} from './approval-signing.mjs';
import {createGitHubSignedRegistry} from './github-signed-registry.mjs';
const {publicKey,privateKey}=generateKeyPairSync('ed25519');
const repository='AlphaActivities/aksarbenlocksmiths',batchId='906',commit='a'.repeat(40);
const manifest=JSON.parse(readFileSync(new URL('../requests/batch-906-approval.json',import.meta.url)));
const encode=x=>({type:'file',encoding:'base64',content:Buffer.from(JSON.stringify(x)).toString('base64')});
test('registry transport retrieves only signed immutable approval revision',async()=>{
 const calls=[];
 const read=createGitHubSignedRegistry({publicKey,readContents:async req=>{
  calls.push(req);
  return encode(req.ref.startsWith('refs/')?signApprovalEntry({repository,batchId,commit},privateKey):manifest);
 }});
 assert.equal((await read(batchId)).commit,commit);
 assert.deepEqual(calls,[{repository,path:'approvals/906.json',ref:'refs/heads/alpha-v2-approval-registry'},{repository,path:'tools/development-engine-v2/requests/batch-906-approval.json',ref:commit}]);
});
test('missing registry entry never retrieves approval source',async()=>{
 let calls=0;
 const read=createGitHubSignedRegistry({publicKey,readContents:async()=>{calls++;return null}});
 await assert.rejects(read(batchId),/not registered/);
 assert.equal(calls,1);
});

test('two consecutive synthetic registry approvals resolve independently and reject tampering',async()=>{
 const ids=['907','908'];
 const entries=new Map(ids.map((id,i)=>[id,signApprovalEntry({repository,batchId:id,commit:String(i+1).repeat(40)},privateKey)]));
 const calls=[];
 const read=createGitHubSignedRegistry({publicKey,readContents:async req=>{
  calls.push(req);
  if(req.ref.startsWith('refs/')) return encode(entries.get(req.path.match(/(\d+)\.json$/)[1]));
  const id=req.path.match(/batch-(\d+)-approval/)[1];
  return encode({...manifest,batchId:id});
 }});
 for(const id of ids) assert.equal((await read(id)).commit,entries.get(id).commit);
 assert.equal(calls.length,4);
 entries.set('908',{...entries.get('908'),commit:'f'.repeat(40)});
 await assert.rejects(read('908'),/Invalid approval signature/);
 assert.equal(calls.length,5);
});
