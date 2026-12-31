import {spawnSync} from 'node:child_process';
import {createHash,generateKeyPairSync,sign,verify} from 'node:crypto';
import {writeFile,mkdir,lstat} from 'node:fs/promises';
import {join} from 'node:path';
import {readPhaseFilesReview} from './quarantine/read-phase-files.review.mjs';
import {bindCapturedPhaseReview,verifySixBoundCapturesReview} from './slots/mike-github-six-capture-binding.review.mjs';
import {decodeMikePngPixels} from '../mike-png-pixels.review.mjs';
import assert from 'node:assert/strict';
import {makeRouteAssetEffectsReview} from '../mike-github-route-assets.review.mjs';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {makeGithubRoutePlanReview,makeGithubRouteControllerReview} from '../mike-github-route-plan.review.mjs';
import {args,before,after} from '../mike-github-route-fixture.review.mjs';
const source=process.env.MIKE_SERVICE_FIXTURE_SOURCE;assert.ok(source);
assert.equal(createHash('sha256').update(await readFile(source)).digest('hex'),'2f3da540460bdf8e6713f1b34941c9d9d3b1b4718e20a97ca55ffad3081a52cc');
const {makePrivateVisualAssetService}=await import(pathToFileURL(source));
const [input,quarantine,image]=process.argv.slice(2);
assert.equal(process.env.MIKE_DURABLE_PHASE_REVIEW,'yes');
const raw=Object.fromEntries(await Promise.all(['before','after'].map(async phase=>[phase,{'/admin/index.html':await readFile(join(input,'assets/admin/index.html')),'/assets/admin.css':await readFile(join(input,phase+'.css'))}])));
const digest=x=>createHash('sha256').update(x).digest('hex');
function release(phase,r){const assets=Object.entries(raw[phase]).map(([path,b])=>({path,sha256:digest(b),length:b.length}));return {...r,assets,manifestDigest:digest(JSON.stringify(assets))}}
const p=makeGithubRoutePlanReview({...args,before:release('before',before),after:release('after',after)}), data=JSON.parse(p.canonical);
const schema='engine_v2_mike_github_route_fixture';
const q=x=>"'"+String(x).replaceAll("'","''")+"'";
function sql(query,role=null,allowFailure=false){
 const owner=role==='mike_route_owner_fixture';
 const r=spawnSync('psql',['-X','-At','-v','ON_ERROR_STOP=1','-c',(owner?'SET ROLE '+role+'; ':'')+query],{encoding:'utf8',env:{...process.env,...(role&&!owner?{PGUSER:role}:{})}});
 if(allowFailure){assert.notEqual(r.status,0);return;}
 assert.equal(r.status,0,r.stderr);return r.stdout.trim().split('\n').at(-1);
}
const claimRole='mike_route_claim_login_fixture',observeRole='mike_route_observe_login_fixture',mediatorRole='mike_route_mediator_login_fixture';
const isStorage=o=>['private-create','private-read'].includes(o.kind);
const hash=x=>createHash('sha256').update(x).digest('hex');
const descriptor=o=>bound.get(o.phase).find(x=>x.permit.slot===o.payload.screenshotSlot).operations.find(x=>x.descriptor.ledgerSlot===o.slot);
const binding=o=>descriptor(o).descriptorDigest;
const brokerArgs=o=>[hash('jti:'+o.slot),binding(o),hash('lease:'+o.slot)].map(q).join(',');
const consumeArgs=o=>[hash('lease:'+o.slot),binding(o),hash(JSON.stringify(descriptor(o).descriptor))].map(q).join(',');
const params=o=>[q(p.digest),q(data.grantDigest),o.slot,q(o.digest)].join(',');
const call=(name,args,role,fail=false)=>sql('SELECT '+schema+'.'+name+'('+args+')',role,fail);
const first=data.ops[0],second=data.ops[1];
assert.equal(call('claim',params(first),claimRole),'f');
const effects={},journal=[],postProofs=new Map(),captureProofs=new Map();
const key=generateKeyPairSync('ed25519'), bound=new Map(), observations=new Map(), readbacks=new Set();
const retained=join(quarantine,'retained');await mkdir(retained,{mode:0o700});
let cpu=0,wall=0;
let phase='before',providerCalls=0,captureInputs=0;
const services=Object.fromEntries(['before','after'].map(phase=>[phase,makePrivateVisualAssetService({metadata:{id:data.releases[phase].version},assets:Object.fromEntries(Object.entries(raw[phase]).map(([path,b])=>[path,[path.endsWith('.html')?'text/html; charset=utf-8':'text/css',b.toString('base64')]]))})]));
const assets=makeRouteAssetEffectsReview({plan:p,mode:args.mode,binding:{readIdentity(){providerCalls++;return services[phase].readIdentity()},readAsset(a){providerCalls++;return services[phase].readAsset(a)}},readVerifiedDeployment:async r=>{providerCalls++;assert.equal(r.version,data.releases[phase].version);return {...r,worker:'aksarben-admin-review',percentage:100,active:true,deploymentReceiptVerified:true}},verifyPermit:async x=>call('observe',params(data.ops[x.slot-1]),observeRole)==='t'});
for(const kind of new Set(data.ops.map(o=>o.kind)))effects[kind]=async(o,t,observed)=>{
 assert.equal(call('observe',params(o),observeRole),'t');
 if(o.slot<data.ops.length)assert.equal(call('claim',params(data.ops[o.slot]),claimRole),'f');
 if(isStorage(o)){
  const post=data.ops.filter(x=>x.phase===o.phase&&x.payload.tag==='post-capture');assert.equal(post.length,2);
  for(const slot of post){assert.ok(postProofs.has(slot.slot));assert.equal(call('settled',params(slot)+','+q(postProofs.get(slot.slot)),observeRole),'t')}
  assert.equal(call('consume_broker',params(o)+','+consumeArgs(o),mediatorRole),'f');
  assert.equal(call('observe_broker',params(o)+','+brokerArgs(o),observeRole),'t');
  assert.equal(call('observe_broker',params(o)+','+brokerArgs(o),observeRole),'f');
  assert.equal(call('settle',params(o)+','+q(hash('premature:'+o.slot)),observeRole),'f');
  call('consume_broker',params(o)+','+consumeArgs(o),claimRole,true);
  assert.equal(call('consume_broker',params(o)+','+[q(hash('wrong')),q(binding(o)),q(hash(JSON.stringify(descriptor(o).descriptor)))].join(','),mediatorRole),'f');
  assert.equal(call('consume_broker',params(o)+','+consumeArgs(o),mediatorRole),'t');
  assert.equal(call('consume_broker',params(o)+','+consumeArgs(o),mediatorRole),'f');
  assert.equal(call('observe_broker',params(o)+','+brokerArgs(o),observeRole),'f');
 }
 let proofDigest=digest(JSON.stringify({slot:o.slot,operationDigest:o.digest}));
 if(assets.effects[kind]){const result=await assets.effects[kind](o,t,observed);assert.equal(result.operationDigest,o.digest);assert.equal(result.providerEvidence,false);
  if(o.payload.tag==='post-capture'){assert.ok(captureProofs.has(o.phase));proofDigest=digest(JSON.stringify({kind:'local-postcapture-identity-review',plan:p.digest,operation:o.digest,captureClosure:captureProofs.get(o.phase),result}));postProofs.set(o.slot,proofDigest)}
 }
 if(kind==='capture-phase'){
  const map=await assets.takeCaptureInputs(o,t,observed);
  for(const [path,b] of Object.entries(raw[phase]))assert.deepEqual(map.readAsset(path).body,b);
  assert.equal(call('observe',params(o),observeRole),'t');
  const release=data.releases[phase];
  const child=spawnSync('bash',['tools/development-engine-v2/mike-github-durable-container-one.review.sh',input,quarantine,phase,image,release.manifestDigest],{stdio:'inherit',timeout:90000});
  assert.equal(child.status,0);
  assert.equal(call('observe',params(o),observeRole),'t');
  const host=JSON.parse(await readFile(join(quarantine,phase+'-host.json'),'utf8'));
  assert.equal(host.phase,phase);assert.equal(host.manifestDigest,release.manifestDigest);assert.equal(host.imageDigest,image);
  assert.equal(host.closed,true);assert.equal(host.nestedRendererObserved,true);assert.ok(['absent','empty'].includes(host.cgroupState));
  assert.match(host.containerId,/^[a-f0-9]{64}$/);assert.ok(host.peakMemoryBytes>0&&host.peakMemoryBytes<=805306368);
  const used=host.postCpuUsec-host.preCpuUsec,elapsed=host.terminalObservedMonoMs-host.startedMonoMs;
  assert.ok(used>0&&used<=60000000&&elapsed>0&&elapsed<=60000&&host.endedMonoMs<=host.terminalObservedMonoMs);
  cpu+=used;wall+=elapsed;assert.ok(cpu<=120000000&&wall<=120000);
  if(phase==='after'){const b=observations.get('before');assert.ok(b.containerId!==host.containerId&&b.terminalObservedMonoMs<=host.startedMonoMs);assert.equal(readbacks.size,3)}
  observations.set(phase,host);
  const st=await lstat(join(quarantine,phase));
  const files=await readPhaseFilesReview({mode:'disposable-quarantine-review-only',phase,directory:join(quarantine,phase),maxBytesEach:o.payload.maxBytesEach,verifyQuarantine:async x=>x.phase===phase&&x.directory===join(quarantine,phase)&&x.device===String(st.dev)&&x.inode===String(st.ino)});
  const rows=files.map(f=>({width:f.width,height:f.height,length:f.bytes.length,sha256:digest(f.bytes),pixelDigest:f.pixelDigest}));
  const payload=JSON.stringify({kind:'local-host-observation-rehearsal-v1',planDigest:p.digest,grantDigest:data.grantDigest,nonce:data.nonce,operationDigest:o.digest,ledgerSlot:o.slot,release,host,rows});
  const signature=sign(null,Buffer.from(payload),key.privateKey);
  assert.ok(verify(null,Buffer.from(payload),key.publicKey,signature));
  assert.equal(verify(null,Buffer.from(payload+' '),key.publicKey,signature),false);
  proofDigest=digest(Buffer.concat([Buffer.from(payload),signature]));
  const fileRows=rows.map(r=>({...r,proofDigest:digest(JSON.stringify({closureProofDigest:proofDigest,...r}))}));
  const capturedPhase={phase,planDigest:p.digest,operationDigest:o.digest,ledgerSlot:o.slot,closureProofDigest:proofDigest,files:files.map((f,i)=>({...f,...fileRows[i]}))};
  bound.set(phase,await bindCapturedPhaseReview({plan:p,phase,capturedPhase,verifyClosedCapture:async observation=>verify(null,Buffer.from(payload),key.publicKey,signature)&&observation.closureProofDigest===proofDigest&&observation.operationDigest===o.digest&&observation.ledgerSlot===o.slot&&JSON.stringify(observation.files)===JSON.stringify(fileRows)}));
  captureProofs.set(phase,proofDigest);
  captureInputs++;
  console.log('PASS: '+phase+' real sandboxed browser, signed local host observation and three PNG bindings after committed DB claim');
 }
 if(isStorage(o)){
  const item=bound.get(phase).find(x=>x.permit.slot===o.payload.screenshotSlot);
  assert.ok(item);const matches=item.operations.filter(x=>x.descriptor.ledgerSlot===o.slot);assert.equal(matches.length,1);
  const path=join(retained,String(o.payload.screenshotSlot)+'.png');
  if(kind==='private-create')await writeFile(path,item.bytes,{flag:'wx',mode:0o600});
  else{const bytes=await readFile(path);assert.deepEqual(bytes,item.bytes);const px=await decodeMikePngPixels(bytes);assert.equal(px.pixelDigest,item.pixelDigest);readbacks.add(o.payload.screenshotSlot)}
  proofDigest=digest(JSON.stringify({operation:o.digest,descriptor:matches[0].digest,bytes:digest(item.bytes)}));
 }
 if(kind==='staging-promotion'){assert.equal(readbacks.size,3);phase='after'}
 if(kind==='receipt-review'){assert.equal(readbacks.size,6);const v=verifySixBoundCapturesReview(bound.get('before'),bound.get('after'));assert.equal(v.operationSlots,12);assert.equal(v.distinctDecodedPairs,3);assert.equal(v.receiptIssued,false)}
 journal.push(o.slot);
 return {fixtureOnly:true,slot:o.slot,proofDigest};
};
const run=makeGithubRouteControllerReview({
 plan:p,
 verifyPlan:async candidate=>candidate.digest===p.digest,
 reservePlan:async candidate=>{
  assert.equal(call('reserve',q(candidate.canonical)+','+q(candidate.digest),'mike_route_owner_fixture'),'t');
  assert.equal(call('reserve',q(candidate.canonical)+','+q(candidate.digest),'mike_route_owner_fixture'),'f');
  assert.equal(call('observe',params(first),observeRole),'f');
  assert.equal(call('claim',params(second),claimRole),'f');
  sql('SELECT * FROM '+schema+'.operation',claimRole,true);
  call('settle',params(first)+','+q('a'.repeat(64)),claimRole,true);
  return true;
 },
 verifyLease:async t=>t.planDigest===p.digest,
 claim:async t=>{
  const o=data.ops[t.slot-1];assert.equal(t.operationDigest,o.digest);
  if(isStorage(o)){
   assert.equal(call('claim',params(o),claimRole),'f');
   const earlier=data.ops.slice(0,o.slot-1).find(isStorage);
   if(earlier)assert.equal(call('claim_broker',params(o)+','+[q(hash('jti:'+earlier.slot)),q(binding(o)),q(hash('lease:'+o.slot))].join(','),claimRole),'f');
   assert.equal(call('claim_broker',params(o)+','+brokerArgs(o),claimRole),'t');
   assert.equal(call('claim_broker',params(o)+','+brokerArgs(o),claimRole),'f');
  }else{
   assert.equal(call('claim',params(o),claimRole),'t');
   assert.equal(call('claim',params(o),claimRole),'f');
  }
  return true;
 },
 observe:async t=>{const o=data.ops[t.slot-1];assert.equal(call('observe',params(o),observeRole),'t');return {status:'persistent-reservation-observed',planDigest:t.planDigest,operationDigest:t.operationDigest,slot:t.slot,hold:true}},
 effects,
 terminal:async(t,result)=>{
  assert.equal(result.fixtureOnly,true);assert.equal(result.slot,t.slot);
  const proofDigest=result.proofDigest;assert.match(proofDigest,/^[a-f0-9]{64}$/);
  assert.equal(call('settle',params(data.ops[t.slot-1])+','+q(proofDigest),observeRole),'t');
  return {status:'independent-operation-success',planDigest:t.planDigest,operationDigest:t.operationDigest,slot:t.slot,proofDigest};
 },
 verifyTerminal:async(t,proof)=>call('settled',params(data.ops[t.slot-1])+','+q(proof.proofDigest),observeRole)==='t'
});
assert.equal((await run()).status,'fixture-sequence-complete');
assert.deepEqual(journal,data.ops.map(o=>o.slot));
assert.equal(captureInputs,2);assert.equal(postProofs.size,4);assert.equal(data.ops.length,36);
console.log('PASS: four fresh postcapture deployment/service checks bound to actual local closure and independently observed committed before twelve retention effects');assert.equal(providerCalls,data.ops.filter(o=>['deployment-proof','service-identity','asset-read'].includes(o.kind)).length);
console.log('PASS: '+providerCalls+' distinct deployment/service/asset fixture calls behind real PostgreSQL observations; two bounded capture input maps from exact baseline RPC source');
await assert.rejects(run());
assert.equal(sql('SELECT count(*) FROM '+schema+'.operation WHERE terminal_at IS NOT NULL'),String(data.ops.length));
assert.equal(sql('SELECT count(*) FROM '+schema+'.operation WHERE consumed_at IS NOT NULL AND kind IN (\'private-create\',\'private-read\')'),'12');
sql('UPDATE '+schema+'.reservation SET revoked=true');
assert.equal(call('claim',params(first),claimRole),'f');
console.log('PASS: '+data.ops.length+' durable route slots with two actual sandboxed Chromium launches, six create-only local files and independent readbacks; local ephemeral signature only; global reservation, controller with separate claim/observer logins, committed readback before effect, replay and unresolved next-slot denial; 12 distinct broker slot/JTI/consume records under separate mediator login; no live grants or effects');


