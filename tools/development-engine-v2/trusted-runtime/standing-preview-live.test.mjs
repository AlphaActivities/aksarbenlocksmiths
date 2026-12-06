import test from 'node:test';
import assert from 'node:assert/strict';
import {readProtectedStandingJson,approvedStandingManifest} from './standing-preview-live.mjs';
test('registry reader rejects arbitrary URL or filename before network',async()=>{let network=0;await assert.rejects(readProtectedStandingJson('../secrets',async()=>{network++;throw Error('network');}),/path rejected/);assert.equal(network,0);});
test('failed registry fetch is not treated as granted permission',async()=>{await assert.rejects(readProtectedStandingJson('revocations.json',async()=>({status:404,ok:false})),/unavailable/);});
test('missing permanent verifier key fails before reading policy',async()=>{let reads=0;await assert.rejects(approvedStandingManifest({manifest:{batchId:'911'},publicKey:'',read:async()=>{reads++;}}),/key absent/);assert.equal(reads,0);});
test('missing public signed grant is fail closed',async()=>{await assert.rejects(approvedStandingManifest({manifest:{batchId:'911'},publicKey:'synthetic',read:async name=>{if(name.endsWith('signed.json'))throw Error('missing signed grant');return {version:1,revokedIds:[]};}}),/missing signed grant/);});
test('Cloudflare uses manual redirects and refuses redirected standing registry responses',async()=>{let options;await assert.rejects(readProtectedStandingJson('revocations.json',async(_,init)=>{options=init;return {status:302,ok:false};}),/unavailable/);assert.equal(options.redirect,'manual');});
