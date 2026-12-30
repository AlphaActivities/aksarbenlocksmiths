import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {makeGithubRoutePlanReview,makeGithubRouteControllerReview} from './mike-github-route-plan.review.mjs';
import {makeRouteAssetEffectsReview} from './mike-github-route-assets.review.mjs';
import {args,before,after} from './mike-github-route-fixture.review.mjs';
const hash=x=>createHash('sha256').update(x).digest('hex');
const files={'/admin/index.html':Buffer.from('<html><link rel="stylesheet" href="/assets/fixture.css"></html>'),'/assets/fixture.css':Buffer.from('.queue {margin: 28px}')};
function manifest(r){const assets=Object.entries(files).map(([path,b])=>({path,sha256:hash(b),length:b.length}));return {...r,assets,manifestDigest:hash(JSON.stringify(assets))}}
function fixture(fail=''){
 const plan=makeGithubRoutePlanReview({...args,before:manifest(before),after:manifest(after)}),p=JSON.parse(plan.canonical);
 let release=p.releases.before,held=0,last=0;const calls=[],captures=[];
 const binding={readIdentity:async()=>{calls.push('service:'+held);return {scope:'private-admin-visual-assets',version:release.version}},readAsset:async({path,version})=>{calls.push('asset:'+held);assert.equal(version,release.version);return new Response(fail==='bad-bytes'?Buffer.from('corrupt'):files[path],{headers:{'content-type':path.endsWith('html')?'text/html':'text/css','x-alpha-visual-version':version}})}};
 const readVerifiedDeployment=async r=>{calls.push('deployment:'+held);assert.equal(r.version,release.version);return {...r,worker:'aksarben-admin-review',percentage:100,active:true,deploymentReceiptVerified:fail!=='proof'}};
 const adapter=makeRouteAssetEffectsReview({plan,mode:args.mode,binding,readVerifiedDeployment,verifyPermit:async x=>{calls.push('permit:'+x.slot);return !(fail==='permit'&&x.kind==='asset-read')}});
 const effects=Object.fromEntries(p.ops.map(o=>[o.kind,async()=>({fixture:true})]));
 Object.assign(effects,adapter.effects,{
 'staging-promotion':async()=>{release=p.releases.after;return {fixture:true}},
 'capture-phase':async(o,t,obs)=>{const map=await adapter.takeCaptureInputs(o,t,obs);captures.push(map);assert.deepEqual(map.readAsset('/assets/fixture.css').body,files['/assets/fixture.css']);return {fixture:true}}
 });
 const run=makeGithubRouteControllerReview({plan,verifyPlan:async()=>true,reservePlan:async()=>true,claim:async t=>{assert.equal(t.slot,last+1);held=t.slot;calls.push('claim:'+held);return true},observe:async t=>({status:'persistent-reservation-observed',planDigest:t.planDigest,operationDigest:t.operationDigest,slot:t.slot,hold:true}),verifyLease:async()=>true,effects,terminal:async(t)=>({status:'independent-operation-success',planDigest:t.planDigest,operationDigest:t.operationDigest,slot:t.slot,proofDigest:hash('proof'+t.slot)}),verifyTerminal:async t=>{calls.push('settle:'+t.slot);last=t.slot;held=0;return true}});
 return {run,p,plan,adapter,calls,captures}
}
test('canonical separate deployment, service and asset operations settle before next provider call',async()=>{
 const f=fixture();assert.equal((await f.run()).status,'fixture-sequence-complete');assert.equal(f.captures.length,2);
 for(const o of f.p.ops.filter(o=>['deployment-proof','service-identity','asset-read'].includes(o.kind))){
 const kind={'deployment-proof':'deployment','service-identity':'service','asset-read':'asset'}[o.kind];
 assert.ok(f.calls.indexOf('claim:'+o.slot)<f.calls.indexOf(kind+':'+o.slot));assert.ok(f.calls.indexOf(kind+':'+o.slot)<f.calls.indexOf('settle:'+o.slot));assert.equal(f.calls.filter(x=>x===kind+':'+o.slot).length,1);
 }
 const mutable=f.captures[0].readAsset('/assets/fixture.css').body;mutable.fill(0);assert.deepEqual(f.captures[0].readAsset('/assets/fixture.css').body,files['/assets/fixture.css']);assert.throws(()=>f.captures[0].readAsset('/secret'));
});
for(const why of ['proof','permit','bad-bytes'])test('holds without capture or subsequent provider calls on '+why,async()=>{
 const f=fixture(why);assert.equal((await f.run()).status,'hold');assert.equal(f.captures.length,0);
 if(why==='proof')assert.ok(!f.calls.some(x=>x.startsWith('service:')));
 if(why==='permit')assert.ok(!f.calls.some(x=>x.startsWith('asset:')));
 if(why==='bad-bytes')assert.equal(f.calls.filter(x=>x.startsWith('asset:')).length,1);
 await assert.rejects(f.run());
});
test('wrong observation, wrong operation, or out-of-order asset denied before any provider call',async()=>{
 const f=fixture(),o=f.p.ops[0],t={planDigest:f.plan.digest,grantDigest:f.p.grantDigest,slot:o.slot,operationDigest:o.digest,budget:o.budget},obs={status:'persistent-reservation-observed',planDigest:f.plan.digest,operationDigest:o.digest,slot:o.slot,hold:true};
 await assert.rejects(f.adapter.effects['deployment-proof'](o,t,{...obs,slot:2}));
 await assert.rejects(f.adapter.effects['deployment-proof']({...o,payload:{tag:'forged'}},t,obs));
 const a=f.p.ops.find(x=>x.kind==='asset-read');await assert.rejects(f.adapter.effects['asset-read'](a,{...t,slot:a.slot,operationDigest:a.digest,budget:a.budget},{...obs,slot:a.slot,operationDigest:a.digest}));
 assert.deepEqual(f.calls,[]);
});
