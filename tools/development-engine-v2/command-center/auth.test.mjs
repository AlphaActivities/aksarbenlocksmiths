import test from 'node:test';
import assert from 'node:assert/strict';
import {loginOwner,logoutOwner,authState,restoreOwner,fetchOwnerSnapshot,signupOwner,createOwnerDraft,listOwnerDrafts,updateOwnerDraft,getEngineeringFailureDetails} from './auth.mjs';
const response=(data,status=200)=>({ok:status===200,status,json:async()=>data});
test('explicit login uses Supabase Auth only, does not encode password in URL',async()=>{
 const captured=[];
 const result=await loginOwner('owner@example.com','temporary-test-password',async(url,opts)=>{captured.push({url,opts});return response({access_token:'testaccess',refresh_token:'testrefresh',expires_in:3600})});
 assert.equal(result.signedIn,true);
 assert(captured[0].url.endsWith('/auth/v1/token?grant_type=password'));
 assert(!captured[0].url.includes('temporary-test-password'));
 assert.equal(JSON.parse(captured[0].opts.body).password,'temporary-test-password');
 assert.equal(captured[0].opts.cache,'no-store');
 const status=await fetchOwnerSnapshot(async(url,opts)=>{
   assert(url.endsWith('/rest/v1/rpc/alpha_v2_command_center_status'));
   assert.equal(opts.headers.Authorization,'Bearer testaccess');
   return response({version:1,mode:'live',generatedAt:'2026-12-07T00:00:00Z',batches:[]});
 });
 assert.equal(status.mode,'live');
 logoutOwner();assert.equal(authState().signedIn,false);
});
test('non-owner account receives no live results and bad credentials fail',async()=>{
 await assert.rejects(()=>loginOwner('owner@example.com','wrong',async()=>response({error:'invalid'},400)),/Login could not be verified/);
 await assert.rejects(()=>fetchOwnerSnapshot(async()=>response(null)),/Sign in required/);
 await loginOwner('owner@example.com','valid',async()=>response({access_token:'token',refresh_token:'refresh',expires_in:1800}));
 await assert.rejects(()=>fetchOwnerSnapshot(async()=>response(null)),/not authorized/);
 assert.equal(authState().signedIn,false);
 logoutOwner();
});
test('expired status response clears tokens, no ghost sessions',async()=>{
 await loginOwner('owner@example.com','valid',async()=>response({access_token:'token',refresh_token:'refresh',expires_in:1800}));
 await assert.rejects(()=>fetchOwnerSnapshot(async()=>response(null,401)),/Session expired/);
 assert.equal(authState().signedIn,false);
});

test('forbidden owner RPC response clears authorization state',async()=>{
 await loginOwner('owner@example.com','valid',async()=>response({access_token:'token',refresh_token:'refresh',expires_in:1800}));
 await assert.rejects(()=>fetchOwnerSnapshot(async()=>response({message:'forbidden'},403)),/not authorized/);
 assert.equal(authState().signedIn,false);
});

test('owner self registration uses the official Auth API without leaking password in URL',async()=>{
 let captured;
 await assert.rejects(()=>signupOwner('owner@example.com','short',async()=>response({})),/at least 12/);
 const result=await signupOwner('owner@example.com','test-password-at-least-12',async(url,options)=>{
   captured={url,options};return response({user:{id:'test-id'}});
 });
 assert.equal(result.requested,true);
 assert(captured.url.endsWith('/auth/v1/signup'));
 assert(!captured.url.includes('test-password-at-least-12'));
 assert.equal(JSON.parse(captured.options.body).email,'owner@example.com');
 assert.equal(captured.options.cache,'no-store');
});
test('owner draft requires a verified session and never releases to autonomous execution',async()=>{
 logoutOwner();
 await assert.rejects(()=>createOwnerDraft({requestId:'26c3fc6e-43d7-49a0-9c73-3d33e83a66a9',client:'mike',title:'Test title',instructions:'Long enough instructions.'}),/Sign in required/);
 await loginOwner('owner@example.com','valid',async()=>response({access_token:'owner-test',refresh_token:'renew',expires_in:1800}));
 const calls=[];
 const draft=await createOwnerDraft({requestId:'26c3fc6e-43d7-49a0-9c73-3d33e83a66a9',client:'darcy',title:'Testing mobile draft',instructions:'Check that this never executes.'},async(url,options)=>{
  calls.push({url,options});return response({id:'8bed48e5-ef00-4db3-b957-595a8bcc01a8',status:'draft',released:false});
 });
 assert.equal(draft.released,false);
 assert(calls[0].url.endsWith('/rest/v1/rpc/alpha_v2_command_center_create_draft'));
 assert.equal(calls[0].options.headers.Authorization,'Bearer owner-test');
 assert.equal(JSON.parse(calls[0].options.body).p_client,'darcy');
 const list=await listOwnerDrafts(async(url)=>{assert(url.endsWith('/rest/v1/rpc/alpha_v2_command_center_list_drafts'));return response({version:1,drafts:[{id:draft.id}]})});
 assert.equal(list.length,1);
 logoutOwner();
});
test('denied owner draft RPC revokes client session',async()=>{
 await loginOwner('owner@example.com','valid',async()=>response({access_token:'owner-test',refresh_token:'renew',expires_in:1800}));
 await assert.rejects(()=>listOwnerDrafts(async()=>response(null)),/Owner approval required/);
 assert.equal(authState().signedIn,false);
});

test('owner can edit an inert draft without queuing or approving execution',async()=>{
 const id='8bed48e5-ef00-4db3-b957-595a8bcc01a8';
 await loginOwner('owner@example.com','valid',async()=>response({access_token:'owner-test',refresh_token:'renew',expires_in:1800}));
 const calls=[];
 const result=await updateOwnerDraft({id,client:'missy',title:'Revised assignment',instructions:'This must remain a private draft.'},async(url,options)=>{
  calls.push({url,options});
  return response({id,status:'draft',released:false});
 });
 assert.equal(result.id,id);
 assert.equal(result.released,false);
 assert(calls[0].url.endsWith('/rest/v1/rpc/alpha_v2_command_center_update_draft'));
 assert.equal(JSON.parse(calls[0].options.body).p_client,'missy');
 await assert.rejects(()=>updateOwnerDraft({id,client:'unknown',title:'x',instructions:'test'}),/valid draft/);
 logoutOwner();
});
test('owner-only diagnostic feed maps original failed engineering receipts to 8000 series',async()=>{
 await loginOwner('owner@example.com','valid',async()=>response({access_token:'owner-test',refresh_token:'renew',expires_in:1800}));
 const details=await getEngineeringFailureDetails(async(url)=>{
  assert(url.endsWith('/rest/v1/rpc/alpha_v2_command_center_failure_details'));
  return response({version:1,failures:[{testId:'8011',originalId:'911',reason:'Acceptance failed',status:'blocked'}]});
 });
 assert.equal(details[0].testId,'8011');
 await assert.rejects(()=>getEngineeringFailureDetails(async()=>response({version:1,failures:[{testId:'8111',originalId:'911',reason:'wrong',status:'blocked'}]})),/Untrusted engineering failure record/);
 logoutOwner();
});

test('remembered session rotates on reopen and explicit sign out clears device',async()=>{
 const records=new Map();
 globalThis.localStorage={getItem:k=>records.get(k)??null,setItem:(k,v)=>records.set(k,v),removeItem:k=>records.delete(k)};
 await loginOwner('owner@example.com','temporary-test-password',async()=>response({access_token:'first',refresh_token:'rotate-one',expires_in:3600}));
 assert(records.size===1);
 const stored=JSON.stringify([...records.values()]);
 assert(!stored.includes('temporary-test-password'));
 assert(!stored.includes('first'));
 logoutOwner();
 assert.equal(records.size,0);
 records.set('alpha-v2-owner-session-v1',JSON.stringify({refresh_token:'rotate-one',expires_at:0}));
 const restored=await restoreOwner(async(url,options)=>{
  assert(url.endsWith('/auth/v1/token?grant_type=refresh_token'));
  assert.equal(JSON.parse(options.body).refresh_token,'rotate-one');
  return response({access_token:'second',refresh_token:'rotate-two',expires_in:3600});
 });
 assert.equal(restored.signedIn,true);
 assert([...records.values()][0].includes('rotate-two'));
 logoutOwner();
 assert.equal(records.size,0);
 delete globalThis.localStorage;
});
