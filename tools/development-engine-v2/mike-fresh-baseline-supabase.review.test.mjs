import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {makeSupabaseBaselineReader} from './mike-fresh-baseline-supabase.review.mjs';
const bucket='alpha-v2-mike-evidence';
const key='fresh-baseline-review/8019/82c04237483c2e89478310e3517e2cfc4ab3d7c7e4bf38b46b5d1c802251c43c/390.png';
const bytes=Buffer.alloc(32,7),digest=createHash('sha256').update(bytes).digest('hex');
const config={publishableKey:'sb_publishable_fixture',readUserToken:async()=> 'a.b.c',readVerifiedCaptureDigest:async()=>digest};
const metadata=()=>Response.json({id:bucket,public:false});
const setup=(fetchImpl,overrides={})=>makeSupabaseBaselineReader({...config,fetchImpl,...overrides});
test('authenticated bounded read uses exact endpoints and no redirects',async()=>{
 const calls=[];
 const read=setup(async(url,opts)=>{calls.push(url);assert.equal(opts.method,'GET');assert.equal(opts.headers.Authorization,'Bearer a.b.c');assert.equal(opts.headers.apikey,config.publishableKey);assert.equal(opts.redirect,'error');assert.equal(opts.cache,'no-store');assert.ok(opts.signal instanceof AbortSignal);return url.includes('/bucket/')?metadata():new Response(bytes);});
 assert.deepEqual(await read(key),{key,private:true,bytes,sha256:digest});
 const base='https://zkmpjxqalntloinlaxmh.supabase.co/storage/v1/';
 assert.deepEqual(calls,[base+'bucket/'+bucket,base+'object/authenticated/'+bucket+'/'+key,base+'bucket/'+bucket]);
});
test('reject secret key',()=>assert.throws(()=>setup(async()=>assert.fail(),{publishableKey:'sb_secret_fixture'}),/Restricted authentication/));
test('reject missing token before network',async()=>assert.rejects(setup(async()=>assert.fail(),{readUserToken:async()=>null})(key),/User token required/));
test('reject out of scope path before network',async()=>assert.rejects(setup(async()=>assert.fail())('../390.png'),/Invalid private review key/));
for(const status of [401,403,404,302,206])test('reject HTTP '+status,async()=>assert.rejects(setup(async()=>new Response('denied',{status}))(key),/request rejected/));
test('reject oversized metadata',async()=>assert.rejects(setup(async()=>new Response('x'.repeat(65537)))(key),/response too large/));
test('cancel oversized streamed capture',async()=>{
 let cancelled=false;
 const stream=new ReadableStream({pull(c){c.enqueue(new Uint8Array(8000001));},cancel(){cancelled=true;}});
 await assert.rejects(setup(async url=>url.includes('/bucket/')?metadata():new Response(stream))(key),/Capture exceeds limit/);
 assert.equal(cancelled,true);
});
test('reject altered bytes',async()=>assert.rejects(setup(async url=>url.includes('/bucket/')?metadata():new Response(Buffer.alloc(32,8)))(key),/digest mismatch/));
test('reject public bucket',async()=>assert.rejects(setup(async()=>Response.json({id:bucket,public:true}))(key),/Private bucket required/));

test('reject partial capture after valid metadata',async()=>assert.rejects(setup(async url=>url.includes('/bucket/')?metadata():new Response(bytes,{status:206}))(key),/request rejected/));
test('reject capture length mismatch after valid metadata',async()=>assert.rejects(setup(async url=>url.includes('/bucket/')?metadata():new Response(bytes,{headers:{'content-length':'33'}}))(key),/Capture length mismatch/));
test('reject oversized declared capture after valid metadata',async()=>assert.rejects(setup(async url=>url.includes('/bucket/')?metadata():new Response(bytes,{headers:{'content-length':'16000001'}}))(key),/Invalid capture length/));
