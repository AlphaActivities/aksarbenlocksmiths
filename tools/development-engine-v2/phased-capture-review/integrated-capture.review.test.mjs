// New cross-module integration only. Actual PNG bytes generated from a local
// synthetic pixel fixture, not Chromium screenshots or a deployed customer app.
// Real exact upstream controller, binder, decoder + new independently signed
// synthetic closure contract. All lease/provider/observer ports are fixtures.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {deflateSync} from 'node:zlib';
import {mkdtemp,writeFile,rm,chmod} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {readPhaseFilesReview} from './quarantine/read-phase-files.review.mjs';
import {makePhaseHostLifecycleReview} from './host/phase-host-lifecycle.review.mjs';
import {makeRouteAssetEffectsReview} from '../mike-github-route-assets.review.mjs';
import {makeGithubRoutePlanReview,makeGithubRouteControllerReview,ceilings} from '../mike-github-route-plan.review.mjs';
import {decodeMikePngPixels} from '../mike-png-pixels.review.mjs';
import {makePhasedCaptureEffectsReview} from './phases/phased-capture.review.mjs';
import {makePhaseClosureReview} from './closure/phase-closure.review.mjs';
import {bindCapturedPhaseReview,verifySixBoundCapturesReview} from './slots/mike-github-six-capture-binding.review.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex'), digest=x=>sha(JSON.stringify(x)), h=x=>x.repeat(64);
const W=[390,820,1440];
function crc32(buf){let c=0xffffffff;for(const b of buf){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0)}return(c^0xffffffff)>>>0}
function chunk(name,data){const all=Buffer.concat([Buffer.from(name),data]),length=Buffer.alloc(4),crc=Buffer.alloc(4);length.writeUInt32BE(data.length);crc.writeUInt32BE(crc32(all));return Buffer.concat([length,all,crc])}
function png(w,v){const head=Buffer.alloc(13);head.writeUInt32BE(w,0);head.writeUInt32BE(1000,4);head[8]=8;head[9]=2;const raw=Buffer.alloc((w*3+1)*1000,v);for(let y=0;y<1000;y++)raw[y*(w*3+1)]=0;return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',head),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))])}
const assets={before:{'/admin/index.html':Buffer.from('<p>fixture</p>'),'/assets/a.css':Buffer.from('.fixture{margin:20px}')},after:{'/admin/index.html':Buffer.from('<p>fixture</p>'),'/assets/b.css':Buffer.from('.fixture{margin:28px}')}};
const rel=(phase,commit,version)=>{const a=Object.entries(assets[phase]).map(([path,bytes])=>({path,sha256:sha(bytes),length:bytes.length}));return {commit,version,releaseDigest:h(phase==='before'?'a':'b'),manifestDigest:digest(a),assets:a}};
const before=rel('before','5881856e33b53e849c36d0ba1b9c598ed49f4388','11111111-1111-4111-8111-111111111111');
const after=rel('after','d39a24009d420f00e1d9bc6b0715f4a326a32069','22222222-2222-4222-8222-222222222222');
const plan=makeGithubRoutePlanReview({mode:'disposable-route-review-only',grantDigest:h('c'),nonce:h('d'),before,after,limits:ceilings,pngMaxBytes:200000});
const p=JSON.parse(plan.canonical);
const pngs={};
for(const phase of ['before','after']){pngs[phase]=[];for(const width of W){const bytes=png(width,phase==='before'?17:42);const d=await decodeMikePngPixels(bytes);pngs[phase].push({width,height:1000,bytes,pixelDigest:d.pixelDigest})}}
async function scenario({badClosure=false,badReadback=false,samePixels=false}={}){
 const run={runId:'123',checkRunId:'456',runAttempt:1,planDigest:plan.digest,grantDigest:p.grantDigest,runNonce:p.nonce,observerId:'isolated-test-observer',controllerId:'isolated-test-controller'};
 const key=generateKeyPairSync('ed25519'), observerPublicKey=key.publicKey.export({format:'pem',type:'spki'});
 const phaseLimits={wallMs:60000,cpuUsec:60000000,memoryBytes:805306368,pids:256,scratchBytes:12000000};
 const close=makePhaseClosureReview({mode:'disposable-phase-closure-review-only',run,observerPublicKey,observerSpkiSha256:sha(key.publicKey.export({format:'der',type:'spki'})),phaseLimits,totalLimits:{...phaseLimits,wallMs:120000,cpuUsec:120000000}});
 const captured=new Map(), verified=new Map(), bound=new Map(), store=new Map(), done=new Set(), claims=new Map(), events=[];
 let allocated=false,active=before.version,adapter,receiptCheck;
 function assertLease(t,o){assert.equal(t.slot,o.slot);assert.equal(t.operationDigest,o.digest);assert.equal(claims.get(t.slot),t.operationDigest);assert.equal(done.size,t.slot-1)}
 const effects={
  'deployment-proof':async o=>{assert.equal(active,p.releases[o.phase].version);return {verifiedFixtureDeployment:true}},
  'service-identity':async o=>{assert.equal(active,p.releases[o.phase].version);return {verifiedFixtureIdentity:true}},
  'asset-read':async o=>({bytes:Buffer.from(assets[o.phase][o.payload.path])}),
  'staging-promotion':async(o,t)=>{assertLease(t,o);assert.equal(store.size,3);assert.equal(events.filter(x=>x.startsWith('read:')).length,3);assert.ok(verified.get('before'));active=after.version;events.push('promotion');return {fixturePromotion:true}},
  'private-create':async(o,t)=>{assertLease(t,o);const b=await bindings(o.phase);const row=b.find(x=>x.permit.slot===o.payload.screenshotSlot);assert.equal(row.permit.writeOperation.ledgerSlot,t.slot);assert.equal(row.permit.writeOperation.operationDigest,t.operationDigest);assert.equal(row.operations[0].descriptor.key,o.payload.key);assert.equal(sha(row.bytes),row.permit.sha256);assert.ok(!store.has(o.payload.key));store.set(o.payload.key,Buffer.from(row.bytes));events.push('write:'+o.payload.screenshotSlot);return {fixtureCreated:true}},
  'private-read':async(o,t)=>{assertLease(t,o);const row=(await bindings(o.phase)).find(x=>x.permit.slot===o.payload.screenshotSlot);assert.equal(row.permit.readOperation.ledgerSlot,t.slot);assert.equal(row.permit.readOperation.operationDigest,t.operationDigest);const returned=Buffer.from(store.get(o.payload.key));if(badReadback&&o.phase==='before'&&o.payload.screenshotSlot===1)returned[0]^=1;assert.equal(sha(returned),row.permit.sha256);const d=await decodeMikePngPixels(returned);assert.equal(d.pixelDigest,row.pixelDigest);events.push('read:'+o.payload.screenshotSlot);return {fixtureReadback:true}},
  'receipt-review':async()=>{assert.equal(store.size,6);assert.equal(events.filter(x=>x.startsWith('read:')).length,6);receiptCheck=verifySixBoundCapturesReview(bound.get('before'),bound.get('after'));events.push('receipt-review');return {fixtureReceiptCheck:receiptCheck}}
 };
 async function bindings(phase){
  if(!bound.has(phase)){
   const v=verified.get(phase);assert.ok(v?.verified);
   const result=await bindCapturedPhaseReview({plan,phase,capturedPhase:adapter.getCapturedPhase(phase),verifyClosedCapture:async o=>{
    if(o.closureProofDigest!==v.proofDigest||o.operationDigest!==v.operationDigest||o.ledgerSlot!==v.ledgerSlot||o.planDigest!==v.planDigest)return false;
    return o.files.every((f,i)=>{const c=v.captures[i];return c.width===f.width&&c.height===f.height&&c.length===f.length&&c.sha256===f.sha256&&c.pixelDigest===f.pixelDigest&&f.proofDigest===digest({closureProofDigest:v.proofDigest,width:f.width,height:f.height,length:f.length,sha256:f.sha256,pixelDigest:f.pixelDigest})});
   }});
   bound.set(phase,result);
  }return bound.get(phase);
 }
 // Latest cb9d47e5 exact split asset adapter, not a duplicate request.
 const routeAssets=makeRouteAssetEffectsReview({plan,mode:'disposable-route-review-only',
  binding:{readIdentity:async()=>({scope:'private-admin-visual-assets',version:active}),
    readAsset:async({path,version})=>{assert.equal(version,active);const phase=version===before.version?'before':'after';return new Response(assets[phase][path],{headers:{'x-alpha-visual-version':version,'content-type':path.endsWith('.html')?'text/html':'text/css'}})}},
  readVerifiedDeployment:async r=>({...r,worker:'aksarben-admin-review',percentage:100,active:r.version===active,deploymentReceiptVerified:true}),
  verifyPermit:async t=>claims.get(t.slot)===t.operationDigest&&done.size===t.slot-1
 });
 Object.assign(effects,routeAssets.effects);
 const quarantineDirs=new Map();
 const host=makePhaseHostLifecycleReview({mode:'disposable-host-lifecycle-review-only',
  verifyLease:async(t,o)=>{assertLease(t,o);return allocated},
  start:async({phase,release,operation,ticket,assets:map})=>{
   assertLease(ticket,operation);assert.ok(allocated);assert.equal(active,release.version);
   assert.deepEqual(map.map(a=>[a.path,sha(a.bytes)]),release.assets.map(a=>[a.path,a.sha256]));
   events.push('capture:'+phase);
   return {phase,containerId:h(phase==='after'?'9':'8'),operationDigest:operation.digest};
  },
  runRenderer:async()=>({exitCode:0,timedOut:false,oomKilled:false}),
  quarantine:async(handle,{phase,operation})=>{
   const dir=await mkdtemp(join(tmpdir(),'alpha-v2-review-png-'));await chmod(dir,0o700);quarantineDirs.set(phase,dir);
   for(const f of pngs[samePixels?'before':phase])await writeFile(join(dir,f.width+'.png'),f.bytes,{mode:0o600,flag:'wx'});
   const files=await readPhaseFilesReview({mode:'disposable-quarantine-review-only',phase,directory:dir,maxBytesEach:operation.payload.maxBytesEach,verifyQuarantine:async o=>o.phase===phase&&o.directory===dir});
   captured.set(phase,files);return files;
  },
  stopAndObserve:async(handle,{phase,operation,ticket,release})=>{
   assertLease(ticket,operation);const a=phase==='after',files=captured.get(phase);
   const expected={phase,...run,operationDigest:operation.digest,ledgerSlot:operation.slot,releaseDigest:release.releaseDigest,manifestDigest:release.manifestDigest,version:release.version,commit:release.commit,imageDigest:h('6'),seccompDigest:h('7'),hostId:'fixture-host',bootId:'33333333-3333-4333-8333-333333333333'};
   const observation={containerId:h(a?'9':'8'),originalPid:a?1235:1234,pidStartTicks:a?'26':'25',cgroupPath:'/docker/fixture-'+phase,cgroupInode:a?'500':'499',startedMonoMs:a?20000:0,endedMonoMs:a?29000:9000,preCpuUsec:10,postCpuUsec:1000010,peakMemoryBytes:1000000,peakPids:16,scratchPeakBytes:files.reduce((n,f)=>n+f.bytes.length,0),networkNone:true,readonlyRoot:true,privateIpc:true,privileged:false,noNewPrivs:true,capabilitiesEmpty:true,seccompFilter:true,nonroot:true,onlyReviewedReadonlyMount:true,outerChrootDenied:true,nestedChrootAllowed:true,nestedPid:true,nestedNet:true,rendererObserved:true,swapMax:0,memoryMax:805306368,pidsMax:256,cpuQuota:100000,cpuPeriod:100000,watchdogEnforced:true,aggregateCpuMonitored:true,captureExitCode:0,timedOut:false,oomKilled:false,dockerStopped:!badClosure,originalPidAbsent:true,cgroupState:'present',cgroupPopulated:0,verifiedStoppedBeforeRemoval:true,terminalObservedMonoMs:a?30000:10000};
   const payload=JSON.stringify({kind:'phase-host-closure-fixture-v1',binding:expected,observation,captures:files.map(f=>({width:f.width,height:f.height,length:f.bytes.length,sha256:sha(f.bytes),pixelDigest:f.pixelDigest}))});

   return {stopped:!badClosure,expected,receipt:{payload,signature:sign(null,Buffer.from(payload),key.privateKey).toString('base64')}};
  },
  verifyClosure:async packet=>{
   const v=await close(packet);
   if(v.verified){verified.set(v.phase,v);events.push('closure:'+v.phase)}
   return v;
  },
  cleanup:async({input})=>{const dir=quarantineDirs.get(input.phase);if(dir){await rm(dir,{recursive:true,force:true});quarantineDirs.delete(input.phase)}return true}
 });
 adapter=makePhasedCaptureEffectsReview({plan,effects,takeCaptureInputs:routeAssets.takeCaptureInputs,decodePng:decodeMikePngPixels,
  verifyEffectTicket:async(t,o)=>{assertLease(t,o);return allocated},
  runPhase:host,
  verifyClosure:async({operation,ticket,captures})=>{
   assertLease(ticket,operation);const v=verified.get(operation.phase);
   if(!v?.verified)return {verified:false};
   return {...v,captures:v.captures.map(({width,height,byteLength,sha256,pixelDigest})=>({width,height,byteLength,sha256,pixelDigest}))};
  }
 });
 const controller=makeGithubRouteControllerReview({plan,verifyPlan:async x=>x.digest===plan.digest,reservePlan:async()=>{assert.ok(!allocated);allocated=true;return true},claim:async t=>{assert.ok(allocated&&!claims.has(t.slot));assert.equal(done.size,t.slot-1);claims.set(t.slot,t.operationDigest);return true},observe:async t=>({status:'persistent-reservation-observed',planDigest:t.planDigest,operationDigest:t.operationDigest,slot:t.slot,hold:true}),verifyLease:async t=>allocated&&done.size===t.slot-1,effects:adapter.effects,
 terminal:async(t,result)=>{assert.equal(claims.get(t.slot),t.operationDigest);assert.equal(done.size,t.slot-1);return {status:'independent-operation-success',slot:t.slot,operationDigest:t.operationDigest,planDigest:t.planDigest,proofDigest:digest({slot:t.slot,result})}},
 verifyTerminal:async(t,v)=>{assert.equal(v.slot,t.slot);done.add(t.slot);return true}
 });
 return {result:await controller(),events,store,claims,done,receiptCheck};
}
test('exact route controller + phased effects + signed closure + six PNG bindings: 36 operations, 12 storage effects, 3 distinct decoded pairs',async()=>{
 const s=await scenario();assert.equal(s.result.status,'fixture-sequence-complete');assert.equal(s.result.executionAuthorized,false);assert.equal(s.result.receiptIssued,false);assert.equal(s.done.size,36);assert.equal(s.claims.size,36);assert.equal(s.store.size,6);assert.equal(s.receiptCheck.operationSlots,12);assert.equal(s.receiptCheck.distinctDecodedPairs,3);
 assert.deepEqual(s.events,['capture:before','closure:before','write:1','read:1','write:2','read:2','write:3','read:3','promotion','capture:after','closure:after','write:4','read:4','write:5','read:5','write:6','read:6','receipt-review']);
});
test('independent closure rejection stops before any write or promotion',async()=>{const s=await scenario({badClosure:true});assert.equal(s.result.status,'hold');assert.equal(s.store.size,0);assert.deepEqual(s.events,['capture:before'])});
test('mutated independent readback stops before promotion and after capture',async()=>{const s=await scenario({badReadback:true});assert.equal(s.result.status,'hold');assert.equal(s.store.size,1);assert.ok(!s.events.includes('promotion'));assert.ok(!s.events.includes('capture:after'))});
test('same decoded before/after pixels refuse fixture receipt even with matching per-file digests',async()=>{const s=await scenario({samePixels:true});assert.equal(s.result.status,'hold');assert.equal(s.store.size,6);assert.ok(!s.events.includes('receipt-review'));assert.equal(s.result.receiptIssued,false)});
