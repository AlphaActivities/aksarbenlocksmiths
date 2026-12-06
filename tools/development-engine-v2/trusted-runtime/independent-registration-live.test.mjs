import {createSignedApprovalLookup} from './signed-approval-entry.mjs';
import {createIndependentApprovalAgreement} from './independent-approval-agreement.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGitHubIndependentRegistration} from './github-independent-registration.mjs';
test('protected main rejects unknown identifier and retrieves approved synthetic registration',async()=>{
 const read=createGitHubIndependentRegistration({readContents:async ({repository,path,ref})=>{
  const response=await fetch(`https://api.github.com/repos/${repository}/contents/${path}?ref=${encodeURIComponent(ref)}`,{headers:{Accept:'application/vnd.github+json'},redirect:'error',signal:AbortSignal.timeout(15000)});
  if(response.status===404)return null;
  if(!response.ok)throw Error('Registration read failed: '+response.status);
  return response.json();
 }});
 assert.equal(await read('999999999999'),null);
 const commit='b6698fc7d43c1747b4a6bad768ebb81320c04169';
 assert.equal(await read('907'),commit);
 const entry={version:1,repository:'AlphaActivities/aksarbenlocksmiths',batchId:'907',commit,signature:'ZfMt2rxy+8t5NXpSXVOggojgQjjh5NeQvyCszCLIwwHbTYVCdET228ekU38kZOX+oZJAdcSAEXc+GOvCWMVtDw=='};
 const publicKey='-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAXVmmPdq2M4jvCSwxrlRSImH8oFbZKh8sgRoO7Fvp8XE=\n-----END PUBLIC KEY-----';
 const lookup=createSignedApprovalLookup({repository:entry.repository,publicKey,readEntry:async()=>entry});
 const agree=createIndependentApprovalAgreement({readIndependentCommit:read,readSignedApproval:async id=>({commit:await lookup(id),manifest:{batchId:id}})});
 assert.equal((await agree('907')).commit,commit);
 const disagree=createIndependentApprovalAgreement({readIndependentCommit:read,readSignedApproval:async()=>({commit:'0'.repeat(40),manifest:{batchId:'907'}})});
 await assert.rejects(()=>disagree('907'),/disagreement/);
});


test('protected registration agrees with actual permanent synthetic signature',async()=>{
 const entry={"version":1,"repository":"AlphaActivities/aksarbenlocksmiths","batchId":"907","commit":"b6698fc7d43c1747b4a6bad768ebb81320c04169","signature":"ZfMt2rxy+8t5NXpSXVOggojgQjjh5NeQvyCszCLIwwHbTYVCdET228ekU38kZOX+oZJAdcSAEXc+GOvCWMVtDw=="};
 const publicKey='-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAXVmmPdq2M4jvCSwxrlRSImH8oFbZKh8sgRoO7Fvp8XE=\n-----END PUBLIC KEY-----';
 const lookup=createSignedApprovalLookup({repository:entry.repository,publicKey,readEntry:async()=>entry});
 const read=createGitHubIndependentRegistration({readContents:async ({repository,path,ref})=>{
 const response=await fetch(`https://api.github.com/repos/${repository}/contents/${path}?ref=${encodeURIComponent(ref)}`,{redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw Error('Registration read failed: '+response.status);
 return response.json();
 }});
 const agree=createIndependentApprovalAgreement({readIndependentCommit:read,readSignedApproval:async id=>({commit:await lookup(id),manifest:{batchId:id}})});
 assert.equal((await agree('907')).commit,entry.commit);
});

test('isolated immutable signed registry agrees with protected main',async()=>{
 const readContents=async ({repository,path,ref})=>{
  const response=await fetch(`https://api.github.com/repos/${repository}/contents/${path}?ref=${encodeURIComponent(ref)}`,{headers:{Accept:'application/vnd.github+json'},redirect:'error',signal:AbortSignal.timeout(15000)});
  if(response.status===404)return null;
  if(!response.ok)throw Error('Registry read failed: '+response.status);
  return response.json();
 };
 const repository='AlphaActivities/aksarbenlocksmiths';
 const publicKey='-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAXVmmPdq2M4jvCSwxrlRSImH8oFbZKh8sgRoO7Fvp8XE=\n-----END PUBLIC KEY-----';
 const lookup=createSignedApprovalLookup({repository,publicKey,readEntry:async id=>{
  const file=await readContents({repository,path:'approvals/'+id+'.json',ref:'c6630e5b5a79579f27abe26997288ffec581be8d'});
  if(!file)return null;
  assert.equal(file.encoding,'base64');
  return JSON.parse(Buffer.from(file.content,'base64').toString('utf8'));
 }});
 const agree=createIndependentApprovalAgreement({readIndependentCommit:createGitHubIndependentRegistration({readContents}),readSignedApproval:async id=>{
  const commit=await lookup(id);
  const file=await readContents({repository,path:'tools/development-engine-v2/requests/batch-'+id+'-approval.json',ref:commit});
  assert.equal(file.encoding,'base64');
  return {commit,manifest:JSON.parse(Buffer.from(file.content,'base64').toString('utf8'))};
 }});
 const approval=await agree('907');
 assert.equal(approval.commit,'b6698fc7d43c1747b4a6bad768ebb81320c04169');
 assert.equal(approval.manifest.policy.productionAllowed,false);
});
