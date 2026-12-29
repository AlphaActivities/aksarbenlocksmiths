import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {deflateSync} from 'node:zlib';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {makePrivateServiceAssetsReview} from './mike-github-service-assets.review.mjs';
import {makeSupabaseFreshStorageProviderReview} from './mike-github-supabase-provider.review.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex'),h=x=>x.repeat(64);
const commit='5881856e33b53e849c36d0ba1b9c598ed49f4388',version='11111111-1111-1111-1111-111111111111';
const source=process.env.MIKE_SERVICE_FIXTURE_SOURCE;
assert.ok(source);assert.equal(sha(await readFile(source)),'2f3da540460bdf8e6713f1b34941c9d9d3b1b4718e20a97ca55ffad3081a52cc');
const {makePrivateVisualAssetService}=await import(pathToFileURL(source));
const css=Buffer.from('.queue { margin: 20px; }'),html=Buffer.from('<html><link rel="stylesheet" href="/assets/fixture.css"></html>');
const manifest=[{path:'/admin/index.html',sha256:sha(html),length:html.length},{path:'/assets/fixture.css',sha256:sha(css),length:css.length}];
const release={commit,version,releaseDigest:h('a'),manifestDigest:sha(JSON.stringify(manifest))};
function serviceFixture(overrides={}){
 const events=[];
 const service=makePrivateVisualAssetService({metadata:{id:version},assets:{'/admin/index.html':['text/html; charset=utf-8',html.toString('base64')],'/assets/fixture.css':['text/css',css.toString('base64')]}});
 const binding={readIdentity(){events.push('service-identity');return service.readIdentity()},readAsset(p){events.push('service-asset');const r=service.readAsset(p);assert.equal(r.headers.get('content-length'),null);return r}};
 const open=makePrivateServiceAssetsReview({mode:'provider-contract-review-only',release,manifest,binding,verifyPermit:async()=>true,predebit:async e=>{events.push('debit:'+e.route);return true},readVerifiedDeployment:async()=>{events.push('deployment');return {...release,worker:'aksarben-admin-review',percentage:100,active:true,deploymentReceiptVerified:true}},...overrides});
 return {open,events};
}
test('exact deployed-source service shape with missing length, independent deployment and each call predebit',async()=>{
 const f=serviceFixture(),m=await f.open();assert.equal(m.providerEvidence,false);assert.equal(m.lengthSource,'bounded-digest-verified-local-bytes');assert.deepEqual(m.readAsset('/assets/fixture.css').body,css);assert.deepEqual(m.readAsset('/admin/index.html').body,html);
 const identity=['debit:independent-deployment-reader','deployment','debit:named-private-service-identity','service-identity'];
 assert.deepEqual(f.events,[...identity,'debit:named-private-service-asset','service-asset',...identity,'debit:named-private-service-asset','service-asset',...identity]);
});
test('deployment source mismatch or service predebit refusal prevents private service calls',async()=>{
 const f=serviceFixture({readVerifiedDeployment:async()=>({...release,worker:'aksarben-admin-review',percentage:100,active:true,deploymentReceiptVerified:false})});await assert.rejects(f.open());assert.ok(!f.events.includes('service-identity'));
 const x=serviceFixture({predebit:async e=>e.route!=='named-private-service-identity'});await assert.rejects(x.open());assert.ok(!x.events.includes('service-identity'));
});
function crc32(buf){let c=0xffffffff;for(const b of buf){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0)}return (c^0xffffffff)>>>0}
function chunk(type,data){const b=Buffer.concat([Buffer.from(type),data]),n=Buffer.alloc(4),c=Buffer.alloc(4);n.writeUInt32BE(data.length);c.writeUInt32BE(crc32(b));return Buffer.concat([n,b,c])}
const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(390,0);ihdr.writeUInt32BE(1000,4);ihdr[8]=8;ihdr[9]=2;
const img=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',deflateSync(Buffer.alloc((390*3+1)*1000))),chunk('IEND',Buffer.alloc(0))]);
const permit={assignment:'8019',engine:'github-chromium',additionalSpendCents:0,productionAllowed:false,runNonce:h('b'),grantDigest:h('c'),releaseDigest:h('d'),planDigest:h('9'),manifestDigest:h('8'),captureProofDigest:h('7'),writeOperation:{kind:'private-create',ledgerSlot:10,operationDigest:h('e')},readOperation:{kind:'private-read',ledgerSlot:11,operationDigest:h('6')},sha256:sha(img),commit,version,phase:'before',width:390,slot:1,length:img.length};
const origin='https://zkmpjxqalntloinlaxmh.supabase.co';
function storageFixture(overrides={}){
 let retained;const events=[];
 const identity=(userId,name)=>({userId,readToken:async()=>name+'.fixture.signature',verifyToken:async token=>({signatureVerified:true,tokenSha256:sha(token),iss:origin+'/auth/v1',sub:userId,aud:'authenticated',role:'authenticated',exp:Math.floor(Date.now()/1000)+120,revoked:false})});
 const writer=identity('22222222-2222-2222-2222-222222222222','writer'),reader=identity('33333333-3333-3333-3333-333333333333','reader');
 const opts={mode:'provider-contract-review-only',permit,publishableKey:'sb_publishable_'+h('f'),writer,reader,verifyPermit:async()=>true,admitOperation:async op=>{events.push('admit:'+op.kind);return {status:'persistent-debit-observed',hold:true,retry:false,executionAuthorized:false,requestDigest:sha(JSON.stringify(op)),operationDigest:op.operationDigest,ledgerSlot:op.ledgerSlot,planDigest:op.planDigest,receiptDigest:sha('receipt:'+op.operationDigest)}},consumeOperation:async(op,receiptDigest)=>({status:'fixture-lease-consumed',requestDigest:sha(JSON.stringify(op)),operationDigest:op.operationDigest,ledgerSlot:op.ledgerSlot,planDigest:op.planDigest,receiptDigest,executionAuthorized:false}),request:async(url,o,bounds)=>{
  events.push(o.method);
  assert.equal(o.redirect,'error');assert.ok(url.startsWith(origin+'/storage/v1/object/'));
  if(o.method==='POST'){assert.equal(o.headers.Authorization,'Bearer writer.fixture.signature');assert.equal(o.headers['x-upsert'],'false');assert.equal(bounds.requestBytes,img.length);retained=Buffer.from(o.body);return {url,redirected:false,ok:true,status:201}}
  assert.equal(o.headers.Authorization,'Bearer reader.fixture.signature');assert.match(url,/\/object\/authenticated\//);assert.equal(bounds.responseBytes,img.length);return {url,redirected:false,ok:true,status:200,headers:new Headers({'content-type':'image/png'}),body:new Response(retained).body};
 },...overrides};
 const port=makeSupabaseFreshStorageProviderReview(opts);
 return {port,events,packet:{key:port.key,createOnly:true,sha256:permit.sha256,bytes:img},opts};
}
test('exact Supabase create-only and independent reader HTTP contract; no real request or evidence authorization',async()=>{
 const f=storageFixture();assert.equal((await f.port.putIfAbsent(f.packet)).state,'awaiting_independent_readback');const r=await f.port.readback();assert.equal(r.state,'provider_contract_bytes_match');assert.equal(r.acceptedEvidence,false);assert.equal(r.executionAuthorized,false);assert.equal(r.sha256,sha(img));assert.deepEqual(f.events,['admit:write','POST','admit:readback','GET']);assert.equal((await f.port.putIfAbsent(f.packet)).state,'held_for_reconciliation');assert.equal((await f.port.readback()).state,'held_for_reconciliation');
});
test('wrong admission digest, wrong user token role or secret API key blocks before HTTP effect',async()=>{
 const a=storageFixture({admitOperation:async()=>({status:'persistent-debit-observed',hold:true,retry:false,executionAuthorized:false,requestDigest:h('0')})});assert.equal((await a.port.putIfAbsent(a.packet)).state,'held_for_reconciliation');assert.deepEqual(a.events,[]);
 const f=storageFixture();const bad=storageFixture({writer:{...f.opts.writer,verifyToken:async t=>({...await f.opts.writer.verifyToken(t),role:'service_role'})}});assert.equal((await bad.port.putIfAbsent(bad.packet)).state,'held_for_reconciliation');assert.deepEqual(bad.events,[]);assert.throws(()=>storageFixture({publishableKey:'sb_secret_fixture'}));
});
test('lost acknowledgement cannot replay and separate readback stays possible',async()=>{
 let n=0;const f=storageFixture({request:async(url,o)=>{if(o.method==='POST'){n++;throw Error('lost response')}return {url,redirected:false,ok:true,status:200,headers:new Headers({'content-type':'image/png'}),body:new Response(img).body}}});assert.equal((await f.port.putIfAbsent(f.packet)).state,'held_for_reconciliation');assert.equal((await f.port.putIfAbsent(f.packet)).state,'held_for_reconciliation');assert.equal(n,1);assert.equal((await f.port.readback()).state,'provider_contract_bytes_match');
});
test('readback denies truncated stream and redirect',async()=>{
 for(const redirect of [false,true]){const f=storageFixture({request:async(url)=>({url,redirected:redirect,ok:true,status:200,headers:new Headers({'content-type':'image/png'}),body:new Response(img.subarray(0,img.length-1)).body})});assert.equal((await f.port.readback()).state,'held_for_reconciliation')}
});


test('distinct screenshot and ledger slots, immutable write and read permits; same reference rejected',async()=>{
 const seen=[];const f=storageFixture({admitOperation:async op=>{seen.push(op);return {status:'persistent-debit-observed',hold:true,retry:false,executionAuthorized:false,requestDigest:sha(JSON.stringify(op)),operationDigest:op.operationDigest,ledgerSlot:op.ledgerSlot,planDigest:op.planDigest,receiptDigest:sha('receipt:'+op.operationDigest)}}});
 assert.equal((await f.port.putIfAbsent(f.packet)).state,'awaiting_independent_readback');assert.equal((await f.port.readback()).state,'provider_contract_bytes_match');
 assert.deepEqual(seen.map(x=>[x.screenshotSlot,x.ledgerSlot,x.operationDigest]),[[1,10,h('e')],[1,11,h('6')]]);
 assert.throws(()=>storageFixture({permit:{...permit,readOperation:{...permit.readOperation,ledgerSlot:10}}}));
 assert.throws(()=>storageFixture({permit:{...permit,readOperation:{...permit.readOperation,operationDigest:h('e')}}}));
 assert.throws(()=>storageFixture({permit:{...permit,operationDigest:h('e')}}));
});
test('cross-operation receipt, wrong durable consumed lease or missing consumption denies HTTP',async()=>{
 const f=storageFixture();
 const x=storageFixture({admitOperation:async op=>({...await f.opts.admitOperation(op),ledgerSlot:11})});
 assert.equal((await x.port.putIfAbsent(x.packet)).state,'held_for_reconciliation');assert.deepEqual(x.events,[]);
 const y=storageFixture({consumeOperation:async(op,r)=>({...await f.opts.consumeOperation(op,r),operationDigest:h('6')})});
 assert.equal((await y.port.putIfAbsent(y.packet)).state,'held_for_reconciliation');assert.deepEqual(y.events,['admit:write']);
 assert.throws(()=>storageFixture({consumeOperation:undefined}));
});
