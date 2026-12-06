import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {generateKeyPairSync} from 'node:crypto';
import {browserPinnedApproval} from '../browser-pinned-approval.mjs';
import {signApprovalEntry} from './approval-signing.mjs';
test('browser requires matching signed and independently registered approval',async()=>{
 const {privateKey,publicKey}=generateKeyPairSync('ed25519');
 const batchId='999999',commit='a'.repeat(40);
 const entry=signApprovalEntry({repository:'AlphaActivities/aksarbenlocksmiths',batchId,commit},privateKey);
 const oldFetch=globalThis.fetch;
 const names=['ALPHA_APPROVAL_PUBLIC_KEY','ALPHA_INDEPENDENT_APPROVAL_COMMITS'];
 const old=names.map(n=>process.env[n]);
 const manifest={...JSON.parse(readFileSync(new URL('../requests/batch-906-approval.json',import.meta.url))),batchId};
 let calls=0,registration=null;
 try {
  process.env[names[0]]=publicKey.export({type:'spki',format:'pem'});
  globalThis.fetch=async url=>{calls++;const independent=url.includes('/alpha-v2-independent-signer/');if(independent&&!registration)return {status:404};const value=independent?registration:url.includes('/approvals/')?entry:manifest;if(independent){assert.equal(url,'https://raw.githubusercontent.com/AlphaActivities/alpha-v2-independent-signer/main/approvals/'+batchId+'.json');return new Response(JSON.stringify(value));}return {ok:true,json:async()=>({type:'file',encoding:'base64',content:Buffer.from(JSON.stringify(value)).toString('base64')})}};
  await assert.rejects(browserPinnedApproval(batchId,'.'),/Independent approval missing/);
  assert.equal(calls,1);
  registration={version:1,repository:'AlphaActivities/aksarbenlocksmiths',batchId,commit:'b'.repeat(40)};
  await assert.rejects(browserPinnedApproval(batchId,'.'),/Independent approval disagreement/);
  registration.commit=commit;
  assert.equal((await browserPinnedApproval(batchId,'.')).commit,commit);
  assert.equal(calls,7);
 } finally {globalThis.fetch=oldFetch;names.forEach((n,i)=>{if(old[i]===undefined)delete process.env[n];else process.env[n]=old[i]});}
});
