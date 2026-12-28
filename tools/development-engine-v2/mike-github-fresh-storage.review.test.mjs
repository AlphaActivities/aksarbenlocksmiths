import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {makeFreshStorageReview} from './mike-github-fresh-storage.review.mjs';
const bytes=Buffer.alloc(100,7),digest=createHash('sha256').update(bytes).digest('hex');
const key='review-fresh/'+'a'.repeat(64)+'/before/'+'b'.repeat(40)+'/11111111-1111-1111-1111-111111111111/390.png';
function fixture(overrides={}){
 const calls=[];let stored;
 const p={mode:'disposable-fixture-only',origin:'https://storage-fixture.invalid',bucket:'private-fixture',key,length:bytes.length,digest,verifyAuthorization:async()=>true,writeAuthenticated:async(url,opt)=>{calls.push('write');assert.equal(opt.headers['x-upsert'],'false');assert.equal(opt.redirect,'error');assert.equal(opt.method,'POST');stored=Buffer.from(opt.body);return {url,redirected:false,ok:true,status:201}},readAuthenticated:async(url,opt)=>{calls.push('read');assert.equal(opt.method,'GET');assert.match(url,/\/authenticated\//);return {url,redirected:false,ok:true,status:200,headers:new Headers({'content-type':'image/png','content-length':String(stored.length)}),body:new Response(stored).body}},...overrides};
 return {s:makeFreshStorageReview(p),calls,packet:{key,bytes,sha256:digest,createOnly:true}};
}
test('separate authenticated transport, create-only then bounded readback; never accepted evidence',async()=>{const f=fixture();assert.equal(await f.s.putIfAbsent(f.packet),true);const r=await f.s.readback();assert.equal(r.status,'fixture-bytes-match');assert.equal(r.acceptedEvidence,false);assert.deepEqual(f.calls,['write','read']);await assert.rejects(f.s.putIfAbsent(f.packet))});
test('unsafe old key, live mode and provider origin rejected',()=>{for(const p of [{key:'before/old.png'},{mode:'live'},{origin:'https://example.com'}])assert.throws(()=>fixture(p))});
test('digest mismatch stops before write',async()=>{const f=fixture();await assert.rejects(f.s.putIfAbsent({...f.packet,bytes:Buffer.alloc(100,8)}));assert.deepEqual(f.calls,[])});
test('revoked write denied',async()=>{const f=fixture({verifyAuthorization:async()=>false});await assert.rejects(f.s.putIfAbsent(f.packet));assert.deepEqual(f.calls,[])});
test('lost write ACK holds and no retry',async()=>{let n=0;const f=fixture({writeAuthenticated:async()=>{n++;throw Error('unknown')}});await assert.rejects(f.s.putIfAbsent(f.packet));await assert.rejects(f.s.putIfAbsent(f.packet));assert.equal(n,1)});
for(const [name,mut] of [['digest',{bodyBytes:Buffer.alloc(100,8)}],['oversized',{bodyBytes:Buffer.alloc(101,7)}],['short',{bodyBytes:Buffer.alloc(99,7)}],['redirect',{redirected:true}],['public URL',{url:'https://example.com'}],['encoded',{encoding:'gzip'}]])test('readback rejects '+name,async()=>{const f=fixture({readAuthenticated:async(url)=>({url:mut.url??url,redirected:mut.redirected??false,ok:true,status:200,headers:new Headers({'content-type':'image/png','content-length':'100',...(mut.encoding?{'content-encoding':mut.encoding}:{})}),body:new Response(mut.bodyBytes??bytes).body})});await assert.rejects(f.s.readback())});
