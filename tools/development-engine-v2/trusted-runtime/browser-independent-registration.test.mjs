import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {browserPinnedApproval} from '../browser-pinned-approval.mjs';
import {signApprovalEntry} from './approval-signing.mjs';
test('browser rejects missing and conflicting independent registration before reading approved source',async()=>{
 const {privateKey,publicKey}=generateKeyPairSync('ed25519');
 const batchId='999999',commit='a'.repeat(40);
 const entry=signApprovalEntry({repository:'AlphaActivities/aksarbenlocksmiths',batchId,commit},privateKey);
 const oldFetch=globalThis.fetch;
 const names=['ALPHA_APPROVAL_PUBLIC_KEY','ALPHA_INDEPENDENT_APPROVAL_COMMITS'];
 const old=names.map(n=>process.env[n]);
 let calls=0;
 try {
  process.env[names[0]]=publicKey.export({type:'spki',format:'pem'});
  globalThis.fetch=async()=>{calls++;return {ok:true,json:async()=>({type:'file',encoding:'base64',content:Buffer.from(JSON.stringify(entry)).toString('base64')})}};
  delete process.env[names[1]];
  await assert.rejects(browserPinnedApproval(batchId,'.'),/snapshot not configured/);
  process.env[names[1]]='{}';
  await assert.rejects(browserPinnedApproval(batchId,'.'),/Independent approval missing/);
  assert.equal(calls,0);
 } finally {globalThis.fetch=oldFetch;names.forEach((n,i)=>{if(old[i]===undefined)delete process.env[n];else process.env[n]=old[i]});}
});
