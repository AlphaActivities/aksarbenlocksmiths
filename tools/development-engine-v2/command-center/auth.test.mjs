import test from 'node:test';
import assert from 'node:assert/strict';
import {loginOwner,logoutOwner,authState,fetchOwnerSnapshot} from './auth.mjs';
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
