import {createSignedApprovalLookup} from './signed-approval-entry.mjs';
import {createIndependentApprovalAgreement} from './independent-approval-agreement.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGitHubIndependentRegistration} from './github-independent-registration.mjs';
test('protected main rejects unknown identifier and retrieves approved synthetic registration',async()=>{
 const read=createGitHubIndependentRegistration({readContents:async ({repository,path,ref})=>{
  const response=await fetch(`https://raw.githubusercontent.com/${repository}/${ref.replace(/^refs\/heads\//,'')}/${path}`,{redirect:'error',signal:AbortSignal.timeout(15000)});
  if(response.status===404)return null;
  if(!response.ok)throw Error('Registration read failed: '+response.status);
  return {type:'file',encoding:'base64',content:Buffer.from(await response.arrayBuffer()).toString('base64')};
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
 const response=await fetch(`https://raw.githubusercontent.com/${repository}/${ref.replace(/^refs\/heads\//,'')}/${path}`,{redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw Error('Registration read failed: '+response.status);
 return {type:'file',encoding:'base64',content:Buffer.from(await response.arrayBuffer()).toString('base64')};
 }});
 const agree=createIndependentApprovalAgreement({readIndependentCommit:read,readSignedApproval:async id=>({commit:await lookup(id),manifest:{batchId:id}})});
 assert.equal((await agree('907')).commit,entry.commit);
});

test('isolated immutable signed registry agrees with protected main',async()=>{
 const readContents=async ({repository,path,ref})=>{
  const response=await fetch(`https://raw.githubusercontent.com/${repository}/${ref.replace(/^refs\/heads\//,'')}/${path}`,{redirect:'error',signal:AbortSignal.timeout(15000)});
  if(response.status===404)return null;
  if(!response.ok)throw Error('Registry read failed: '+response.status);
  return {type:'file',encoding:'base64',content:Buffer.from(await response.arrayBuffer()).toString('base64')};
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

test('production browser verifier accepts isolated signed registry through real transport',async()=>{
 const {browserPinnedApproval}=await import('../browser-pinned-approval.mjs');
 const original=globalThis.fetch;
 const old=process.env.ALPHA_APPROVAL_PUBLIC_KEY;
 try {
 process.env.ALPHA_APPROVAL_PUBLIC_KEY='-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAXVmmPdq2M4jvCSwxrlRSImH8oFbZKh8sgRoO7Fvp8XE=\n-----END PUBLIC KEY-----';
 globalThis.fetch=async (url,options)=>{
  if(url.startsWith('https://raw.githubusercontent.com/'))return original(url,options);
  const u=new URL(url);
  assert.equal(u.origin,'https://api.github.com');
  const prefix='/repos/AlphaActivities/aksarbenlocksmiths/contents/';
  assert.ok(u.pathname.startsWith(prefix));
  const path=u.pathname.slice(prefix.length);
  const ref=u.searchParams.get('ref');
  const pinned=ref==='refs/heads/alpha-v2-approval-registry'?'c6630e5b5a79579f27abe26997288ffec581be8d':ref;
  assert.match(pinned,/^[a-f0-9]{40}$/);
  const response=await original('https://raw.githubusercontent.com/AlphaActivities/aksarbenlocksmiths/'+pinned+'/'+path,{redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!response.ok)return response;
  return Response.json({type:'file',encoding:'base64',content:Buffer.from(await response.arrayBuffer()).toString('base64')});
 };
 const approval=await browserPinnedApproval('907',process.cwd());
 assert.equal(approval.commit,'b6698fc7d43c1747b4a6bad768ebb81320c04169');
 assert.equal(approval.manifest.policy.productionAllowed,false);
 }finally{globalThis.fetch=original;if(old===undefined)delete process.env.ALPHA_APPROVAL_PUBLIC_KEY;else process.env.ALPHA_APPROVAL_PUBLIC_KEY=old;}
});
