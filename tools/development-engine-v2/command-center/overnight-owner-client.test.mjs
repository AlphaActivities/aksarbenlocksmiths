import test from 'node:test';
import assert from 'node:assert/strict';
import {fetchOwnerOvernightStatus,fetchOvernightThroughExistingOwnerAuth,validateOwnerOvernightSnapshot} from './overnight-owner-client.mjs';

const row={version:1,batchId:'0800',state:'disabled',revision:0,total:1,
 queued:1,running:0,verified:0,retryable:0,blocked:0,
 productionAllowed:false,additionalSpendCents:0,
 updatedAt:'2026-12-08T05:56:28Z'};
const opts={
 supabaseUrl:'https://zkmpjxqalntloinlaxmh.supabase.co/',
 publicApiKey:'sb_publishable_synthetic_test_only',
 ownerAccessToken:'synthetic.access.token'
};

test('signed in owner requests only the exact protected RPC',async()=>{
 const x=await fetchOwnerOvernightStatus({...opts,fetcher:async(url,init)=>{
  assert.equal(url,'https://zkmpjxqalntloinlaxmh.supabase.co/rest/v1/rpc/alpha_v2_overnight_owner_status');
  assert.equal(init.method,'POST');
  assert.equal(init.redirect,'error');
  assert.equal(init.cache,'no-store');
  assert.equal(init.headers.apikey,opts.publicApiKey);
  assert.equal(init.headers.Authorization,'Bearer '+opts.ownerAccessToken);
  assert.equal(init.body,'{}');
  return {status:200,ok:true,json:async()=>row};
 }});
 assert.deepEqual(x,{batchId:'0800',state:'disabled',total:1,
  queued:1,running:0,verified:0,retryable:0,blocked:0,revision:0});
 assert(!JSON.stringify(x).includes('token'));
});

test('owner authentication denied before network when credentials are missing',async()=>{
 let calls=0;
 for(const patch of [
  {ownerAccessToken:''},{publicApiKey:''},{supabaseUrl:'http://alpha.example.invalid/'},
  {supabaseUrl:'https://zkmpjxqalntloinlaxmh.supabase.co/other'},
  {supabaseUrl:'https://user:pass@alpha.example.invalid/'},
  {supabaseUrl:'https://zkmpjxqalntloinlaxmh.supabase.co/?q=token'},
  {supabaseUrl:'https://attacker.example.invalid/'},
 ]){
  await assert.rejects(fetchOwnerOvernightStatus({...opts,...patch,
   fetcher:async()=>{calls++;throw Error('Must not call network')}}));
 }
 assert.equal(calls,0);
});

test('Supabase owner denial and missing owner session never expose a status',async()=>{
 for(const code of [401,403]){
  await assert.rejects(fetchOwnerOvernightStatus({...opts,
   fetcher:async()=>({status:code,ok:false})}),/Signed in owner session required/);
 }
 await assert.rejects(fetchOwnerOvernightStatus({...opts,
  fetcher:async()=>({status:200,ok:true,json:async()=>null})}),/Signed in owner session required/);
});

test('reject unauthenticated server errors or forged mutable execution fields',async()=>{
 const fake={...row};
 for(const patch of [
  {batchId:'0801'},{state:'running'},{total:0},{total:2},{queued:0},
  {running:1,queued:0},{productionAllowed:true},{additionalSpendCents:1},
  {revision:-1},{revision:'0'},{verified:1},{blocked:5},
  {version:2}
 ]){
  assert.throws(()=>validateOwnerOvernightSnapshot({...fake,...patch}),
   /Untrusted private overnight owner status/);
 }
});

test('a disabled or missing owner status is never described as an active execution',()=>{
 const x=validateOwnerOvernightSnapshot({version:1,batchId:'0800',
  state:'not-registered',total:0,verified:0,
  productionAllowed:false,additionalSpendCents:0});
 assert.equal(x.state,'not-registered');
 assert.equal(x.running,0);
});

test('existing Command Center RPC adapter returns only validated aggregate without handling tokens',async()=>{
 const calls=[];
 const status=await fetchOvernightThroughExistingOwnerAuth({authorizedRpc:async(name,data)=>{
  calls.push({name,data});
  return row;
 }});
 assert.deepEqual(calls,[{name:'alpha_v2_overnight_owner_status',data:{}}]);
 assert.equal(status.batchId,'0800');
 assert.equal(status.state,'disabled');
 assert.equal(status.running,0);
 assert.equal(status.total,1);
 assert(!JSON.stringify(status).includes('accessToken'));
});

test('unapproved RPC response and absent owner auth fail closed',async()=>{
 await assert.rejects(fetchOvernightThroughExistingOwnerAuth(),/Signed in owner session required/);
 await assert.rejects(fetchOvernightThroughExistingOwnerAuth({
  authorizedRpc:async()=>null}),/Signed in owner session required/);
 await assert.rejects(fetchOvernightThroughExistingOwnerAuth({
  authorizedRpc:async()=>({...row,productionAllowed:true})}),/Untrusted private overnight owner status/);
});
