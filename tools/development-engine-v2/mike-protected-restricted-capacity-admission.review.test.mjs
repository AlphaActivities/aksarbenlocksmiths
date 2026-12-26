import test from 'node:test';
import assert from 'node:assert/strict';
import {limits} from './mike-capacity.review.mjs';
import {mikeCapacitySourcePinDigest} from './mike-capacity-restricted-ports.review.mjs';
import {composeRestrictedMikeCapacityReviewPorts,composeProtectedMikeRestrictedCapacityReview} from './mike-protected-restricted-capacity-admission.review.mjs';
const keys=Object.keys(limits),t=Date.UTC(2026,11,25,12),releaseSha='1'.repeat(40);
const request={assignmentId:'8019',grantDigest:'a'.repeat(64),originalManifest:'b'.repeat(64),originalInstance:'alpha-v2-8019-'+'b'.repeat(64)},id='mike-'+request.grantDigest;
const estimate=Object.fromEntries(keys.map(k=>[k,1]));
const hex=b=>Buffer.from(b).toString('hex');
const gate=()=>({ALPHA_V2_MIKE_EVIDENCE_ENABLED:'1',ALPHA_V2_MIKE_CAPACITY_REVIEW_ENABLED:'1'});
async function key(){const k=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);const s=await crypto.subtle.exportKey('spki',k.publicKey);return {privateKey:k.privateKey,pin:{spkiHex:hex(s),sha256:hex(await crypto.subtle.digest('SHA-256',s))}};}
const meter=await key(),terminal=await key();
const sign=async(p,k)=>({payload:p,signature:hex(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},k,new TextEncoder().encode(JSON.stringify(['mike-capacity-evidence-v1',p.kind,Object.values(p)]))))});
async function fixture(opts={}){
 const pinnedSources=Object.fromEntries(keys.map(k=>[k,{provider:'fixture',scopeId:k}])),sourcePinDigest=await mikeCapacitySourcePinDigest(pinnedSources);
 const expected={instanceId:'fixture-instance',terminalState:'complete',terminalAt:t-3000,coveredAt:t-2000,receiptDigest:'c'.repeat(64),coverageDigest:'d'.repeat(64)};
 const calls=[],plan={...request,estimate:{...estimate}},env=gate();let state=opts.state??'absent';
 const config={pinnedSources,sourcePinDigest,releaseSha,meterKey:meter.pin,terminalKey:terminal.pin,now:()=>t,
 readMeterEvidence:async({resource,periodStart})=>{
  calls.push('meter:'+resource);return sign({kind:'meter',version:1,releaseSha,sourcePinDigest,resource,...pinnedSources[resource],scope:'account-wide',complete:true,authoritative:true,sampled:false,periodStart,used:1,usedUpperBound:2,observedAt:t-1000,coveredThrough:t-1000,validThrough:t+10000,sourceEvidenceDigest:'e'.repeat(64),...(opts.badMeter&&resource==='requests'?{sampled:true}:{})},meter.privateKey);
 },
 readTerminalEvidence:async()=>{calls.push('terminal-proof');return sign({kind:'terminal',version:1,releaseSha,sourcePinDigest,requestId:id,...expected,issuedAt:t-1000,receiptDigest:expected.receiptDigest,coverageDigest:expected.coverageDigest},terminal.privateKey);},
 lookupExpectedTerminal:async()=>({...expected})
 };
 // Terminal payload must preserve exact signed canonical order, unlike arbitrary object spreads.
 config.readTerminalEvidence=async()=>{calls.push('terminal-proof');return sign({kind:'terminal',version:1,releaseSha,sourcePinDigest,requestId:id,instanceId:expected.instanceId,terminalState:expected.terminalState,terminalAt:expected.terminalAt,coveredAt:expected.coveredAt,issuedAt:t-1000,receiptDigest:expected.receiptDigest,coverageDigest:expected.coverageDigest,...(opts.badTerminal?{receiptDigest:'f'.repeat(64)}:{})},terminal.privateKey);};
 const deps={
  resolveVerifiedPlan:async()=>{calls.push('plan');if(opts.unauthorized)throw Error('fixture denied');return plan;},
  verifyAuthorization:async()=>{calls.push('authorization');return opts.drift&&calls.includes('publish')?{...plan,estimate:{...estimate,requests:2}}:plan;},
  evidenceConfig:config,
  telemetrySql:async(s,...v)=>{calls.push('publish');assert.match(s.join('?'),/engine_v2_mike_capacity\.publish_batch/);assert.deepEqual(JSON.parse(v[5]),Object.fromEntries(keys.map(k=>[k,2])));return [{effective_role:opts.wrongRole?'postgres':'mike_capacity_telemetry_review',allowed:!opts.deniedPublish}];},
  reservationSql:async(s,...v)=>{
   const sql=s.join('?');assert.equal(v[0],id);
   if(sql.includes('engine_v2_mike_capacity.lookup')){calls.push('lookup');return [{effective_role:'mike_capacity_reservation_review',result:{requestId:id,state,...(state==='absent'?{}:{estimate:{...estimate}})}}];}
   if(sql.includes('engine_v2_mike_capacity.reserve'))calls.push('reserve');else if(sql.includes('engine_v2_mike_capacity.resume'))calls.push('resume');else throw Error('unexpected SQL');
   assert.deepEqual(JSON.parse(v[1]),estimate);state='held';return [{effective_role:'mike_capacity_reservation_review',allowed:true}];
  },
  accountingSql:async(s,...v)=>{assert.equal(v[0],id);const sql=s.join('?');if(sql.includes('engine_v2_mike_capacity.record_terminal')){calls.push('record-terminal');state='terminal';}else if(sql.includes('engine_v2_mike_capacity.settle')){calls.push('settle');state='settled';}else throw Error('unexpected SQL');return [{effective_role:'mike_capacity_accounting_review',allowed:true}];}
 };
 return {env,deps,calls,state:()=>state};
}
test('dedicated disabled gate denies before any dependency property or provider use',()=>{
 const p=new Proxy({},{get(){throw Error('dependency accessed');}});
 for(const fn of [composeRestrictedMikeCapacityReviewPorts,composeProtectedMikeRestrictedCapacityReview])assert.throws(()=>fn({ALPHA_V2_MIKE_EVIDENCE_ENABLED:'1'},p),/review disabled/);
});
test('valid isolated signed meters reach restricted RPCs only and return informational hold',async()=>{
 const f=await fixture(),run=composeRestrictedMikeCapacityReviewPorts(f.env,f.deps);
 assert.deepEqual(Object.keys(run),['prepare','recordTerminal','settle']);
 const p=await run.prepare(request);assert.equal(p.state,'held');assert.equal(p.executionAuthorized,false);assert.equal(p.launchAuthorized,false);
 assert.equal(f.calls.filter(x=>x==='reserve').length,1);assert.ok(f.calls.indexOf('publish')<f.calls.indexOf('reserve'));assert.equal(f.calls.includes('record-terminal'),false);
 f.env.ALPHA_V2_MIKE_CAPACITY_REVIEW_ENABLED='0';const before=f.calls.length;await assert.rejects(()=>run.prepare(request),/review disabled/);assert.equal(f.calls.length,before);
});
for(const opts of [{unauthorized:true},{badMeter:true},{wrongRole:true},{deniedPublish:true},{drift:true}])test('denied or uncertain capacity path holds closed '+JSON.stringify(opts),async()=>{
 const f=await fixture(opts),run=composeRestrictedMikeCapacityReviewPorts(f.env,f.deps);await assert.rejects(()=>run.prepare(request));assert.equal(f.calls.includes('reserve'),false);assert.equal(f.calls.includes('resume'),false);if(opts.unauthorized)assert.deepEqual(f.calls,['plan']);
});
test('held review uses only resume; terminal/settled never reserve or publish',async()=>{
 const f=await fixture({state:'held'});await composeRestrictedMikeCapacityReviewPorts(f.env,f.deps).prepare(request);assert.equal(f.calls.includes('resume'),true);assert.equal(f.calls.includes('reserve'),false);
 for(const state of ['terminal','settled']){const q=await fixture({state});const r=await composeRestrictedMikeCapacityReviewPorts(q.env,q.deps).prepare(request);assert.equal(r.state,state);assert.equal(q.calls.includes('publish'),false);assert.equal(q.calls.includes('reserve'),false);}
});
test('terminal evidence uses separate accounting RPC; tamper or absent hold denies',async()=>{
 const f=await fixture({state:'held'}),r=composeRestrictedMikeCapacityReviewPorts(f.env,f.deps);assert.equal((await r.recordTerminal(request)).state,'terminal');assert.equal((await r.settle(request)).state,'settled');assert.ok(f.calls.indexOf('record-terminal')<f.calls.indexOf('settle'));
 for(const opts of [{state:'absent'},{state:'held',badTerminal:true}]){const q=await fixture(opts);await assert.rejects(()=>composeRestrictedMikeCapacityReviewPorts(q.env,q.deps).recordTerminal(request));assert.equal(q.calls.includes('record-terminal'),false);}
});
test('shared role SQL connection refused at construction',async()=>{const f=await fixture();f.deps.accountingSql=f.deps.reservationSql;assert.throws(()=>composeRestrictedMikeCapacityReviewPorts(f.env,f.deps),/separate restricted capacity/);assert.deepEqual(f.calls,[]);});

test('outer factory cannot be switched on by an injected plan resolver or approval result',()=>{assert.throws(()=>composeProtectedMikeRestrictedCapacityReview(gate(),{resolveVerifiedPlan:()=>({approved:true}),verifyAuthorization:()=>({approved:true})}),/Protected recovery capabilities missing/)});
test('outer factory requires genuinely authenticated historical checkpoint before database/provider construction',()=>{let calls=0;assert.throws(()=>composeProtectedMikeRestrictedCapacityReview(gate(),{fetchGitHubAuthenticated:()=>{calls++;},estimate:()=>{calls++;},postgres:()=>{calls++;}}));assert.equal(calls,0);});
