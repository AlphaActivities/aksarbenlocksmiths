import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {makeGithubRoutePlanReview,makeGithubRouteControllerReview,ceilings} from './mike-github-route-plan.review.mjs';
import {h,asset,before,after,args,plan} from './mike-github-route-fixture.review.mjs';
const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
test('all six screenshot slots have distinct create/read debits; no Cloudflare browser/workflow budget; capture precedes storage',()=>{
 const p=JSON.parse(plan().canonical);
 assert.equal(p.ops.filter(o=>o.kind==='capture-phase').length,2);
 assert.deepEqual(p.ops.filter(o=>o.kind==='private-create').map(o=>o.payload.screenshotSlot),[1,2,3,4,5,6]);
 assert.deepEqual(p.ops.filter(o=>o.kind==='private-read').map(o=>o.payload.screenshotSlot),[1,2,3,4,5,6]);
 assert.equal(new Set(p.ops.map(o=>o.digest)).size,p.ops.length);
 assert.deepEqual([p.totals[3],p.totals[4],p.totals[6]],[0,0,0]);
 assert(p.ops.length>12);
 const promotion=p.ops.findIndex(o=>o.kind==='staging-promotion');
 assert(p.ops.slice(0,promotion).filter(o=>o.kind==='private-read').length===3);
 for(const phase of ['before','after']){
  const a=p.ops.filter(o=>o.phase===phase);
  const capture=a.findIndex(o=>o.kind==='capture-phase');
  assert.deepEqual(a.slice(capture+1,capture+3).map(o=>[o.kind,o.payload.tag]),[['deployment-proof','post-capture'],['service-identity','post-capture']]);
  assert.equal(a[capture+3].kind,'private-create');
  assert(a.slice(capture+1,capture+3).every(o=>o.budget[2]>0&&o.budget[0]>0));
  assert(a.findIndex(o=>o.kind==='asset-read')<a.findIndex(o=>o.kind==='capture-phase'));
 }
});
test('worst case oversized image/asset plans rejected rather than extending quota',()=>{
 const big=[asset('/admin/index.html',1000000),asset('/assets/a.css',1000000),asset('/assets/b.js',1000000)];
 assert.throws(()=>makeGithubRoutePlanReview({...args,pngMaxBytes:700000,before:{...before,assets:big,manifestDigest:sha(big)},after:{...after,assets:big,manifestDigest:sha(big)}}));
 assert.throws(()=>makeGithubRoutePlanReview({...args,limits:[5000000,5000000,100,1,0,10000000,0]}));
 assert.throws(()=>makeGithubRoutePlanReview({...args,after:{...after,manifestDigest:h('0')}}));
 assert.throws(()=>makeGithubRoutePlanReview({...args,mode:'live'}));
});
function ports(p,fail=''){
 const journal=[],effects={},rows=JSON.parse(p.canonical).ops;
 let held=null,last=0;
 const tickets=[];
 for(const kind of new Set(rows.map(o=>o.kind))) effects[kind]=async(o,t)=>{
  assert.equal(held,t.slot);assert.equal(o.digest,t.operationDigest);journal.push('effect:'+o.kind+':'+o.slot);
  if(fail==='effect'&&o.kind==='capture-phase')throw Error('ambiguous');
  return {ok:true};
 };
 return {journal,tickets,verifyPlan:async()=>true,reservePlan:async()=>{journal.push('reserve');return fail!=='reserve'},verifyLease:async t=>!(fail==='lease'&&t.slot===2),
 claim:async t=>{assert.equal(t.slot,last+1);assert.equal(held,null);held=t.slot;tickets.push(t);journal.push('claim:'+t.slot);return true},
 observe:async t=>{journal.push('observe:'+t.slot);return {status:'persistent-reservation-observed',planDigest:t.planDigest,operationDigest:fail==='observe'?h('a'):t.operationDigest,slot:t.slot,hold:true}},
 effects,terminal:async t=>({status:'independent-operation-success',planDigest:t.planDigest,operationDigest:t.operationDigest,slot:t.slot,proofDigest:h('f')}),
 verifyTerminal:async t=>{if(fail==='terminal')return false;assert.equal(held,t.slot);held=null;last=t.slot;journal.push('settled:'+t.slot);return true}};
}
test('every operation must be reserved and observed before effect, including both browser launches',async()=>{
 const p=plan(),q=ports(p),run=makeGithubRouteControllerReview({plan:p,...q});
 const r=await run();assert.equal(r.status,'fixture-sequence-complete');assert.equal(r.receiptIssued,false);
 for(const o of JSON.parse(p.canonical).ops){const j=q.journal;assert(j.indexOf('claim:'+o.slot)<j.indexOf('observe:'+o.slot));assert(j.indexOf('observe:'+o.slot)<j.indexOf('effect:'+o.kind+':'+o.slot));assert(j.indexOf('effect:'+o.kind+':'+o.slot)<j.indexOf('settled:'+o.slot))}
 await assert.rejects(run());
});
for(const f of ['reserve','observe','lease','effect','terminal'])test('fail closed without retry on '+f,async()=>{
 const p=plan(),q=ports(p,f),run=makeGithubRouteControllerReview({plan:p,...q});
 assert.equal((await run()).status,'hold');
 if(['reserve','observe'].includes(f))assert(!q.journal.some(x=>x.startsWith('effect:')));
 if(f==='terminal')assert.equal(q.journal.filter(x=>x.startsWith('effect:')).length,1);
 if(f==='effect')assert(!q.journal.some(x=>x.startsWith('effect:private-create')));
 await assert.rejects(run());
});
test('tampered plan rejected even when attacker recalculates digest',()=>{
 const p=JSON.parse(plan().canonical);p.ops[0].budget[3]=1;
 const tampered={canonical:JSON.stringify(p),digest:sha(p)};
 assert.throws(()=>makeGithubRouteControllerReview({plan:tampered,...ports(tampered)}));
});
