import test from 'node:test';
import assert from 'node:assert/strict';
import {createGitHubIndependentRegistration} from './github-independent-registration.mjs';
const entry={version:1,repository:'AlphaActivities/aksarbenlocksmiths',batchId:'999999',commit:'a'.repeat(40)};
const encode=x=>({type:'file',encoding:'base64',content:Buffer.from(JSON.stringify(x)).toString('base64')});
test('registration uses only protected signer main',async()=>{const read=createGitHubIndependentRegistration({readContents:async req=>{assert.deepEqual(req,{repository:'AlphaActivities/alpha-v2-independent-signer',ref:'refs/heads/main',path:'approvals/999999.json'});return encode(entry)}});assert.equal(await read(entry.batchId),entry.commit)});
test('missing or malformed registration fails closed',async()=>{for(const value of [null,encode({...entry,batchId:'999998'}),encode({...entry,repository:'other/repo'}),encode({...entry,commit:'invalid'})]){const read=createGitHubIndependentRegistration({readContents:async()=>value});if(value===null)assert.equal(await read(entry.batchId),null);else await assert.rejects(read(entry.batchId),/Invalid independent registration/);await assert.rejects(read('../main'),/Invalid batch ID/)}});
