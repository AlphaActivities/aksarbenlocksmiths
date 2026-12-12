import test from 'node:test';
import assert from 'node:assert/strict';
import {makeMikeAuthenticatedGitHub} from './mike-evidence-authenticated-github.mjs';
const root='/repos/AlphaActivities/aksarbenlocksmiths';
test('requires separate evidence capability',()=>assert.throws(()=>makeMikeAuthenticatedGitHub({}),/evidence capability/));
test('evidence reads do not use deployment credentials',async()=>{
 const calls=[];
 const p=makeMikeAuthenticatedGitHub({}, {readEvidence:async path=>{calls.push(path);return {id:123}},fetcher:async()=>{throw Error('unexpected network')}});
 assert.deepEqual(await p.request(root+'/actions/runs/123'),{id:123});
 assert.deepEqual(calls,[root+'/actions/runs/123']);
 await assert.rejects(p.request(root+'/git/refs/heads/main',{method:'PATCH',body:{sha:'a'.repeat(40),force:false}}),/outside/);
 await assert.rejects(p.verifyPrivateStagingGuards(),/configuration is missing/);
});
