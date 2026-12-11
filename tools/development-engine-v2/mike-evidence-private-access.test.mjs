import test from 'node:test';
import assert from 'node:assert/strict';
import {makeMikePrivateAccess} from './mike-evidence-private-access.mjs';
const env={ALPHA_V2_MIKE_EVIDENCE_ENABLED:'1'};
test('disabled execution cannot probe staging',()=>assert.throws(()=>makeMikePrivateAccess({},()=>{throw Error('unexpected')}),/disabled/));
test('requires unauthenticated Cloudflare Access redirect',async()=>{
 const check=makeMikePrivateAccess(env,async(url,options)=>{
 assert.equal(url,'https://aksarben-admin-review.gta-alpha-activities.workers.dev/admin/');
 assert.equal(options.redirect,'manual');assert.equal(options.credentials,'omit');
 return new Response(null,{status:302,headers:{location:'https://example.cloudflareaccess.com/cdn-cgi/access/login/test'}});
 });assert.equal(await check(),true);
});
test('rejects public responses and unrelated redirects',async()=>{
 for(const [status,location] of [[200,null],[302,null],[302,'https://example.com/cdn-cgi/access/login/test'],[302,'https://example.cloudflareaccess.com/other'],[302,'http://example.cloudflareaccess.com/cdn-cgi/access/login/test']]){
 const check=makeMikePrivateAccess(env,async()=>new Response(null,{status,headers:location?{location}:{}}));
 assert.equal(await check(),false);
 }
});
test('network errors fail closed',async()=>assert.rejects(makeMikePrivateAccess(env,async()=>{throw Error('network failure')})(),/network failure/));
