import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CLIENTS,SAMPLE,normalizeSnapshot,normalizedBatch,batchPercentage,featuredBatch,clientCounts,escapeHtml,batchTrack,displayBatchId,splitBatchTracks,groupBatchTotals} from './model.mjs';
import {readProtectedStatus} from './app.mjs';
const snapshot=normalizeSnapshot(SAMPLE,{demo:true});
test('all four client integrations remain visible, including Darcy',()=>{
 assert.deepEqual(CLIENTS.map(x=>x.id),['mike','missy','juan','darcy']);
 assert(CLIENTS.every(x=>x.preview.startsWith('https://')&&x.preview.includes('workers.dev')));
});
test('green progress represents independently verified assignments, not blocked or queued',()=>{
 assert.equal(batchPercentage({total:300,verified:204}),68);
 assert.equal(batchPercentage({total:300,verified:0}),0);
 assert.equal(batchPercentage({total:0,verified:0}),0);
 assert.equal(snapshot.totals.total,326);
 assert.equal(snapshot.totals.verified,217);
 assert.equal(snapshot.totals.blocked,1);
 assert.equal(featuredBatch(snapshot).id,'demo-large-wave');
 assert.equal(clientCounts(snapshot,'darcy').batches,1);
});
test('one batch supports only 300 tasks and a forged verified status is rejected',()=>{
 const b=SAMPLE.batches[0];
 assert.throws(()=>normalizedBatch({...b,total:900},{demo:true}),/Inconsistent/);
 assert.throws(()=>normalizedBatch({...b,status:'verified'},{demo:true}),/Unverified completion/);
 assert.throws(()=>normalizedBatch({...b,blocked:-1},{demo:true}),/Invalid/);
 assert.throws(()=>normalizedBatch({...b,verified:300,queued:0,running:0,blocked:0,updatedAt:'invalid'},{demo:true}),/timestamp/);
});
test('sample data cannot be mislabeled as authenticated live data',()=>{
 assert.throws(()=>normalizeSnapshot(SAMPLE),/mode mismatch/);
 assert.throws(()=>normalizeSnapshot({...SAMPLE,mode:'live'},{demo:true}),/mode mismatch/);
 assert.throws(()=>normalizeSnapshot({...SAMPLE,batches:[SAMPLE.batches[0],SAMPLE.batches[0]]},{demo:true}),/Duplicated/);
});
test('valid authenticated snapshot supports genuine 900+ task histories in multiple bounded batches',()=>{
 const batches=Array.from({length:4},(_,i)=>({...SAMPLE.batches[0],id:String(1000+i),total:300,verified:300,running:0,queued:0,blocked:0,status:'verified'}));
 const live=normalizeSnapshot({version:1,mode:'live',generatedAt:'2026-12-07T04:00:00Z',batches});
 assert.equal(live.totals.verified,1200);
 assert.equal(live.totals.blocked,0);
});
test('HTML output escapes external strings and app does not embed credentials',()=>{
 assert.equal(escapeHtml('<script>"&\'</script>'),'&lt;script&gt;&quot;&amp;&#39;&lt;/script&gt;');
 const js=readFileSync(new URL('./app.mjs',import.meta.url),'utf8');
 assert(!/sb_secret_|SERVICE_ROLE|PRIVATE_KEY|Authorization:\s*Bearer/i.test(js));
 assert(js.includes("credentials:'same-origin'"));
});
test('protected status uses same origin, no-store, rejects untrusted JSON and unauthorized responses',async()=>{
 globalThis.window={location:{href:'https://dashboard.example/command-center/'}};
 const valid={version:1,mode:'live',generatedAt:'2026-12-07T04:00:00Z',batches:[]};
 let url,options;
 const fetcher=async(u,o)=>{url=u;options=o;return {ok:true,status:200,headers:new Map([['content-type','application/json']]),json:async()=>valid}};
 const result=await readProtectedStatus(fetcher);
 assert.equal(result.mode,'live');
 assert.equal(url.href,'https://dashboard.example/command-center/api/status');
 assert.equal(options.credentials,'same-origin');
 assert.equal(options.cache,'no-store');
 await assert.rejects(()=>readProtectedStatus(async()=>({ok:false,status:401})),/Authentication required/);
 await assert.rejects(()=>readProtectedStatus(async()=>({ok:true,status:200,headers:new Map([['content-type','text/html']])})),/Invalid protected response/);
 delete globalThis.window;
});
test('PWA shell is standalone, inaccessible to search indexing and never caches private status',()=>{
 const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
 const sw=readFileSync(new URL('./sw.js',import.meta.url),'utf8');
 const manifest=JSON.parse(readFileSync(new URL('./manifest.webmanifest',import.meta.url),'utf8'));
 assert(html.includes('data-tab="clients"')&&html.includes('data-tab="batches"'));
 assert(html.includes('noindex,nofollow'));
 assert.equal(manifest.display,'standalone');
 assert.match(sw,/Never cache authenticated API responses/);
 assert(sw.includes("includes('/api/')"));
});

test('owner-only login is explicit and embedded application contains no password',()=>{
 const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
 const app=readFileSync(new URL('./app.mjs',import.meta.url),'utf8');
 const auth=readFileSync(new URL('./auth.mjs',import.meta.url),'utf8');
 assert(html.includes('id="login-form"')&&html.includes('autocomplete="current-password"'));
 assert(app.includes('await loginOwner(')&&app.includes('fetchOwnerSnapshot()'));
 assert(auth.includes('/rest/v1/rpc/alpha_v2_command_center_status'));
 assert(!auth.includes('JOSH2026'));
 assert(!app.includes('JOSH2026'));
 assert(!auth.includes('sb_secret_'));
});

test('engineering display IDs start at 8000 and never skip a historic lab number',()=>{
 const historic=Array.from({length:18},(_,i)=>String(900+i));
 const displayed=historic.map(displayBatchId);
 assert.deepEqual(displayed,Array.from({length:18},(_,i)=>String(8000+i)));
 assert.equal(batchTrack('011'),'support');
 assert.equal(batchTrack('001'),'delivery');
 assert.equal(batchTrack('900'),'engineering');
 assert.equal(batchTrack('917'),'engineering');
 assert.equal(displayBatchId('001'),'001');
 assert.equal(displayBatchId('011'),'011'); // Never mislabel a standalone repair as Batch 011.
});
test('separate real client batch one from standalone checkpoint and engineering tests',()=>{
 const date='2026-12-07T06:00:00Z';
 const mk=(id,total,verified,status='verified')=>({id,client:'mike',total,verified,running:0,queued:0,blocked:total-verified,status,updatedAt:date});
 const batches=[mk('001',10,10),mk('011',1,1),mk('900',1,1),mk('901',1,0,'blocked')];
 const live=normalizeSnapshot({version:1,mode:'live',generatedAt:date,batches});
 const lanes=splitBatchTracks(live);
 assert.deepEqual(lanes.delivery.map(x=>x.id),['001']);
 assert.deepEqual(lanes.support.map(x=>x.id),['011']);
 assert.deepEqual(lanes.engineering.map(x=>x.id),['900','901']);
 assert.equal(groupBatchTotals(lanes.delivery).verified,10);
 assert.equal(groupBatchTotals(lanes.engineering).verified,1);
 assert.equal(clientCounts(live,'mike').verified,10);
});

test('missing historical execution time stays unknown rather than pretending it just ran',()=>{
 const base={id:'901',client:'mike',total:1,verified:1,running:0,queued:0,blocked:0,status:'verified',updatedAt:null};
 assert.equal(normalizedBatch(base).updatedAt,null);
 assert.equal(featuredBatch({batches:[base,{...base,id:'001',updatedAt:'2026-11-30T00:15:09Z'}]}).id,'001');
 assert.throws(()=>normalizedBatch({...base,updatedAt:'not a date'}),/timestamp/);
});

test('internal batch 0800 is displayed as engineering assignment 8018 without rewriting its canonical ID',()=>{
 const b={id:'0800',client:'mike',total:1,verified:1,running:0,queued:0,blocked:0,status:'verified',updatedAt:null};
 const live=normalizeSnapshot({version:1,mode:'live',generatedAt:'2026-12-09T06:00:00Z',batches:[b]});
 assert.equal(displayBatchId('0800'),'8018');
 assert.equal(splitBatchTracks(live).engineering[0].id,'0800');
 assert.equal(splitBatchTracks(live).delivery.length,0);
 assert.equal(batchPercentage(live.batches[0]),100);
});
