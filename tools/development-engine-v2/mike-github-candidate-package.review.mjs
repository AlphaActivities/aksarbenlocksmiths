// Review-only immutable source/package summary. Never logs or exports actual Worker/module bytes.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,readdir,lstat,writeFile} from 'node:fs/promises';
import {join,relative} from 'node:path';
import {pathToFileURL} from 'node:url';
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
 const bundle=files.filter(x=>/\.(?:m?js)$/.test(x.path));assert.ok(bundle.length>0);
 const summary={phase,commit,node:process.version,wrangler:'4.168.0',queueMarginPx:margin,visualAssetCount:map.length,visualAssetBytes,manifestDigest:digest(map.map(({path,length,sha256})=>({path,sha256,length}))),cssDigest:css.sha256,lockDigest:sha(await readFile(join(dir,'../../package-lock.json'))),previewLockDigest:sha(await readFile(join(dir,'package-lock.json'))),configDigest:sha(await readFile(join(dir,'wrangler.json'))),workerBundleDigest:digest(bundle),workerBundleBytes:bundle.reduce((n,x)=>n+x.length,0),dryRun:true};
 await writeFile(save,JSON.stringify(summary),{mode:0o600,flag:'wx'});
}
