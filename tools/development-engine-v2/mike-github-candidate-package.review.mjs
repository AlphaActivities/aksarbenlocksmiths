// Review-only immutable source/package summary. Never logs or exports actual Worker/module bytes.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,readdir,lstat,writeFile} from 'node:fs/promises';
import {join,relative} from 'node:path';
import {pathToFileURL} from 'node:url';
import {sealInactiveVersionReview} from './mike-github-inactive-version-seal.review.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const digest=x=>sha(JSON.stringify(x));
const isHex=x=>/^[a-f0-9]{64}$/.test(x);
const [phase,commit,dir,out,save]=process.argv.slice(2);
assert.equal(process.env.MIKE_INACTIVE_PACKAGE_REVIEW,'yes');
if(phase==='compare'){
 const b=JSON.parse(await readFile(commit,'utf8')),a=JSON.parse(await readFile(dir,'utf8'));
 assert.equal(b.phase,'before');assert.equal(a.phase,'after');
 assert.equal(b.commit,'5881856e33b53e849c36d0ba1b9c598ed49f4388');assert.equal(a.commit,'d39a24009d420f00e1d9bc6b0715f4a326a32069');
 assert.equal(b.lockDigest,a.lockDigest);assert.equal(b.previewLockDigest,a.previewLockDigest);assert.equal(b.configDigest,a.configDigest);
 assert.equal(b.queueMarginPx,20);assert.equal(a.queueMarginPx,28);
 assert.notEqual(b.manifestDigest,a.manifestDigest);assert.notEqual(b.cssDigest,a.cssDigest);assert.notEqual(b.workerBundleDigest,a.workerBundleDigest);
 assert.equal(b.workerBundleDigest,'bc010ac12df230e1958c60614a4c8471e2bea0bf6eabc90b81d45c3e5ba88f4f');
 assert.equal(a.workerBundleDigest,'99d5cc1c5d762ce3f5bc814d598f4d30fdac8f14cb1c8b5684977382c28ed008');
 assert.equal(b.manifestDigest,'2b3c57e105f9df38eb0b238ddd54e6b401ab6a4a4503c585753e2dc945b5936c');
 assert.equal(a.manifestDigest,'45fbbcf7178b442e9f42d8f6bfc00eed569ef2e72f0292c4bffc277ac595d35f');
 assert.equal(a.seal?.fixtureOnly,true);
 for(const v of [b,a])assert.ok(isHex(v.manifestDigest)&&isHex(v.workerBundleDigest)&&v.visualAssetCount===3&&v.visualAssetBytes>0&&v.workerBundleBytes>0);
 console.log('PASS: actual immutable Git source builds; both version-upload dry runs; three allowlisted visual assets per phase; compiled CSS margin 20-to-28 with retained radius/accent; no content artifacts, provider credentials, upload or deployment');
 console.log('REVIEW_BUILD_FINGERPRINTS '+JSON.stringify({kind:'inactive-candidate-local-build-review',executionAuthorized:false,uploadAuthorized:false,before:b,after:a}));
}else{
 assert.ok(['before','after'].includes(phase));
 const {assets}=await import(pathToFileURL(join(dir,'baseline/worker/assets.mjs')));
 const {visualAssetPaths}=await import(pathToFileURL(join(dir,'baseline/worker/visual-assets.mjs')));
 assert.ok(Array.isArray(visualAssetPaths)&&visualAssetPaths.length===3&&new Set(visualAssetPaths).size===3);
 const map=visualAssetPaths.map(path=>{
  assert.ok(path==='/admin/index.html'||/^\/assets\/[A-Za-z0-9_-]{1,120}\.(css|js)$/.test(path));
  assert.ok(Object.hasOwn(assets,path));
  const [type,b64]=assets[path];const bytes=Buffer.from(b64,'base64');
  assert.equal(bytes.toString('base64'),b64);assert.ok(bytes.length>0&&bytes.length<=1000000);
  assert.ok(type.startsWith(path.endsWith('.css')?'text/css':path.endsWith('.js')?'application/javascript':'text/html'));
  return {path,bytes,sha256:sha(bytes),length:bytes.length};
 });
 assert.equal(map.filter(x=>x.path==='/admin/index.html').length,1);
 assert.equal(map.filter(x=>x.path.endsWith('.css')).length,1);assert.equal(map.filter(x=>x.path.endsWith('.js')).length,1);
 const css=map.find(x=>x.path.endsWith('.css'));const text=css.bytes.toString('utf8');
 const margin=phase==='before'?20:28;
 const rule=text.match(/\.c1-queue-group\s*\{([^}]+)\}/)?.[1]??'';
 assert.ok(new RegExp('(?:^|;)margin:\\s*'+margin+'px\\s+0(?:;|$)').test(rule));
 assert.ok(/(?:^|;)border-radius:\s*12px(?:;|$)/.test(rule));
 assert.ok(/(?:^|;)border-inline-start:\s*5px\s+solid\s+var\(--queue-accent\)(?:;|$)/.test(rule));
 const visualAssetBytes=map.reduce((n,x)=>n+x.length,0);assert.ok(visualAssetBytes<=3000000);
 // Hash actual dry-run bundle output; no output paths or bytes are emitted.
 const files=[];
 async function walk(d){for(const name of (await readdir(d)).sort()){const f=join(d,name);const st=await lstat(f);assert.ok(!st.isSymbolicLink());if(st.isDirectory())await walk(f);else{assert.ok(st.isFile()&&st.size<=25000000);const b=await readFile(f);files.push({path:relative(out,f),length:b.length,sha256:sha(b)})}}}
 await walk(out);
 const bundle=files.filter(x=>/\.(?:m?js)$/.test(x.path));assert.equal(bundle.length,1);assert.equal(bundle[0].path,'gateway.js');
 const summary={phase,commit,node:process.version,wrangler:'4.168.0',queueMarginPx:margin,visualAssetCount:map.length,visualAssetBytes,manifestDigest:digest(map.map(({path,length,sha256})=>({path,sha256,length}))),cssDigest:css.sha256,lockDigest:sha(await readFile(join(dir,'../../package-lock.json'))),previewLockDigest:sha(await readFile(join(dir,'package-lock.json'))),configDigest:sha(await readFile(join(dir,'wrangler.json'))),workerBundleDigest:digest(bundle),workerBundleBytes:bundle.reduce((n,x)=>n+x.length,0),dryRun:true};
 summary.moduleSha256=bundle[0].sha256;
 if(phase==='after'){
  const moduleBytes=await readFile(join(out,'gateway.js'));
  const options={mode:'inactive-version-body-review-only',moduleBytes,baselineVersion:'11111111-1111-4111-8111-111111111111'};
  const seal=sealInactiveVersionReview(options),body=seal.copyBody(),decoded=JSON.parse(body.toString('utf8'));
  assert.equal(decoded.main_module,'gateway.js');assert.equal(decoded.modules.length,1);assert.equal(sha(Buffer.from(decoded.modules[0].content_base64,'base64')),bundle[0].sha256);
  assert.equal(decoded.bindings.length,4);
  assert.equal(decoded.bindings.filter(x=>x.type==='inherit'&&x.version_id===options.baselineVersion).length,3);
  assert.equal(decoded.bindings.filter(x=>x.type==='version_metadata').length,1);
  assert.equal(seal.summary.bodySha256,sha(body));assert.equal(seal.summary.bodyBytes,body.length);
  assert.equal(sealInactiveVersionReview(options).summary.bodySha256,seal.summary.bodySha256);
  assert.throws(()=>sealInactiveVersionReview({...options,baselineVersion:'latest'}));
  assert.throws(()=>sealInactiveVersionReview({...options,mode:'live'}));
  const altered=Buffer.from(moduleBytes);altered[0]^=1;
  assert.throws(()=>sealInactiveVersionReview({...options,moduleBytes:altered}));
  summary.seal={...seal.summary,fixtureOnly:true,actualPrivateRequestDigest:null};
  console.log('PASS: deterministic modern version JSON body, exact module replay, immutable binding inheritance, latest/live/tampering denied; fixture version, no upload');
 }
 await writeFile(save,JSON.stringify(summary),{mode:0o600,flag:'wx'});
}
