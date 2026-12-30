import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {makeGithubRoutePlanReview,makeGithubRouteControllerReview,ceilings} from '../../mike-github-route-plan.review.mjs';
import {makePhasedCaptureEffectsReview} from './phased-capture.review.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex'),d=x=>sha(JSON.stringify(x)),h=x=>x.repeat(64);
const payloads={before:Buffer.from('<html>before</html>'),after:Buffer.from('<html>after</html>')};
const release=phase=>{const assets=[{path:'/admin/index.html',sha256:sha(payloads[phase]),length:payloads[phase].length}];return {commit:phase==='before'?'5881856e33b53e849c36d0ba1b9c598ed49f4388':'d39a24009d420f00e1d9bc6b0715f4a326a32069',version:phase==='before'?'11111111-1111-4111-8111-111111111111':'22222222-2222-4222-8222-222222222222',releaseDigest:h(phase==='before'?'a':'b'),manifestDigest:d(assets),assets}};
function fixture(fail=''){
 const plan=makeGithubRoutePlanReview({mode:'disposable-route-review-only',grantDigest:h('c'),nonce:h('d'),before:release('before'),after:release('after'),limits:ceilings,pngMaxBytes:200000});
 const calls=[],claimed=new Set(),terminal=new Set(),all=JSON.parse(plan.canonical).ops;
 let adapter;
 const effects=Object.fromEntries(all.map(o=>[o.kind,async(op)=>{
  calls.push(op.kind+':'+op.phase);
  if(op.kind==='asset-read')return {bytes:Uint8Array.from(fail==='bad-asset'?Buffer.from('x'):payloads[op.phase])};
  if(op.kind==='private-create'||op.kind==='private-read'){
   const captured=adapter.getCapturedPhase(op.phase);assert.equal(captured.files.length,3);
   const bytes=captured.files.find(f=>f.width===op.payload.width).bytes;assert.equal(bytes[0],op.phase==='before'?1:2);
  }
  return {};
 }]));
 adapter=makePhasedCaptureEffectsReview({plan,effects,verifyEffectTicket:async(t)=>claimed.has(t.slot)&&(t.slot===1||terminal.has(t.slot-1)),runPhase:async(input)=>{
  calls.push('render:'+input.phase);assert.equal(input.assets.length,1);assert.equal(Buffer.from(input.assets[0].bytes).toString(),payloads[input.phase].toString());
  return {phase:input.phase,files:[390,820,1440].slice(0,fail==='missing-width'?2:3).map((width,i)=>({width,bytes:Uint8Array.from([input.phase==='before'?1:2,i,...new Uint8Array(80)])}))};
 },decodePng:async(bytes)=>({complete:true,decoded:true,width:[390,820,1440][bytes[1]],height:1000,pixelDigest:sha(bytes)}),verifyClosure:async({operation,ticket,captures})=>({verified:fail!=='closure',closed:fail!=='closure',planDigest:plan.digest,grantDigest:h('c'),runNonce:h('d'),version:release(operation.phase).version,commit:release(operation.phase).commit,releaseDigest:release(operation.phase).releaseDigest,manifestDigest:release(operation.phase).manifestDigest,phase:operation.phase,operationDigest:operation.digest,ledgerSlot:ticket.slot,proofDigest:h(operation.phase==='before'?'f':'9'),captures:fail==='closure-mismatch'?captures.slice(1):captures})});
 const controller=makeGithubRouteControllerReview({plan,effects:adapter.effects,verifyPlan:async()=>true,reservePlan:async()=>true,verifyLease:async()=>true,claim:async ticket=>{claimed.add(ticket.slot);return true},observe:async t=>({status:'persistent-reservation-observed',planDigest:t.planDigest,operationDigest:t.operationDigest,slot:t.slot,hold:true}),terminal:async(t,result)=>{
  const o=all[t.slot-1];if(o.kind==='capture-phase')assert.ok(!result.files);
  return {status:'independent-operation-success',slot:t.slot,operationDigest:t.operationDigest,planDigest:t.planDigest,proofDigest:h('e')};
 },verifyTerminal:async(t)=>{const o=all[t.slot-1];if(fail==='terminal'&&o.kind==='private-read'&&o.phase==='before')return false;terminal.add(t.slot);return true}});
 return {controller,adapter,calls,all,plan};
}
test('actual upstream route controller runs separate phases; promotion follows three before readbacks',async()=>{
 const f=fixture(),r=await f.controller();assert.equal(r.status,'fixture-sequence-complete');assert.equal(f.calls.filter(x=>x==='render:before').length,1);assert.equal(f.calls.filter(x=>x==='render:after').length,1);
 const promotion=f.calls.indexOf('staging-promotion:after');assert.equal(f.calls.slice(0,promotion).filter(x=>x==='private-read:before').length,3);
 const one=f.adapter.getCapturedPhase('before');one.files[0].bytes[0]=99;assert.equal(f.adapter.getCapturedPhase('before').files[0].bytes[0],1);
});
for(const failure of ['bad-asset','missing-width','closure','closure-mismatch','terminal'])test('hold prevents AFTER promotion: '+failure,async()=>{const f=fixture(failure);assert.equal((await f.controller()).status,'hold');assert.ok(!f.calls.includes('staging-promotion:after'));assert.ok(!f.calls.includes('render:after'));if(failure!=='terminal')assert.ok(!f.calls.includes('private-create:before'))});
test('direct effect out of canonical order denied before invocation',async()=>{const f=fixture(),op=f.all.find(o=>o.kind==='capture-phase');await assert.rejects(f.adapter.effects['capture-phase'](op,{planDigest:f.plan.digest}));assert.ok(!f.calls.length)});
