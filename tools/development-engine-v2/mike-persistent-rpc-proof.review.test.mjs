import test from 'node:test';
import assert from 'node:assert/strict';
import {makePersistentRpcAuthority,reviewPlanDigest,snapshotReviewPlan} from './mike-persistent-rpc-proof.review.mjs';
import {fixtureAuthority,reviewFixturePlan,memoryStore,syntheticTransports} from './mike-persistent-rpc-proof.fixture.mjs';
import {digestReviewValue} from './mike-fixed-rpc-mediation.review.mjs';
import {hex,inputs} from './mike-fixed-rpc-mediation.fixture.mjs';
async function setup(opts={}){
 const plan=await reviewFixturePlan(), db=memoryStore(plan), t=syntheticTransports(opts),f=await fixtureAuthority(plan,db.store,t.transports);
 return {plan,db,t,...f};
}
const prove=async(f,slot,c=f.challenge(slot))=>f.authority.issue(slot,c,await f.observeCatalog({...f.base,slot,challenge:c}));
test('two fresh wrappers complete exact ordered slots, never grant execution',async()=>{
 const f=await setup(); const a=await f.wrapper(),b=await f.wrapper();
 let r=await a.run(1,inputs.lookup);assert.equal(r.status,'fixture-confirmed');assert.equal(r.executionAuthorized,false);assert.equal(r.hold,true);
 assert.equal((await b.run(1,inputs.lookup)).status,'held');assert.equal((await b.run(2,inputs.reserve)).status,'fixture-confirmed');
 assert.equal(f.db.read().state,'complete');assert.equal(f.t.rpcCount(),2);
});
test('competing instances only one reaches RPC',async()=>{
 const f=await setup();const a=await f.wrapper(),b=await f.wrapper();
 const res=await Promise.all([a.run(1,inputs.lookup),b.run(1,inputs.lookup)]);
 assert.equal(res.filter(x=>x.status==='fixture-confirmed').length,1);assert.equal(f.t.rpcCount(),1);
});
test('out of order cannot consume a slot',async()=>{
 const f=await setup(),w=await f.wrapper();assert.equal((await w.run(2,inputs.reserve)).status,'held');assert.equal(f.db.read().state,'ready');assert.equal(f.t.rpcCount(),0);
});
test('claimed and process disappears, regenerated authority cannot replay',async()=>{
 const f=await setup(),p=await prove(f,1);assert.ok(p);
 const other=await makePersistentRpcAuthority(f.cfg);
 assert.equal(await other.issue(1,f.challenge(1,hex(7)),await f.observeCatalog({...f.base,slot:1,challenge:f.challenge(1,hex(7))})),null);
 assert.equal(f.db.read().state,'held');assert.equal(f.db.read().attempts.length,1);
});
test('lost commit acknowledgement leaves durable hold',async()=>{
 const f=await setup({commitLost:true}),a=await f.wrapper(),b=await f.wrapper();
 assert.equal((await a.run(1,inputs.lookup)).status,'held');assert.equal((await b.run(1,inputs.lookup)).status,'held');assert.equal((await b.run(2,inputs.reserve)).status,'held');
 assert.equal(f.db.read().state,'held');assert.equal(f.t.rpcCount(),1);
});
test('denied mutation remains held',async()=>{
 const f=await setup({denied:true}),w=await f.wrapper();
 assert.equal((await w.run(1,inputs.lookup)).status,'fixture-confirmed');
 assert.equal((await w.run(2,inputs.reserve)).status,'held');assert.equal(f.db.read().state,'held');
 assert.equal((await (await f.wrapper()).run(2,inputs.reserve)).status,'held');assert.equal(f.t.rpcCount(),2);
});
test('invalid or missing receipt cannot clear claim',async()=>{
 const f=await setup(),w=await f.wrapper({observeCommit:async p=>({...await f.observeCommit(p),signature:'0'.repeat(128)})});
 assert.equal((await w.run(1,inputs.lookup)).status,'held');assert.equal(f.db.read().state,'held');assert.equal((await (await f.wrapper()).run(1,inputs.lookup)).status,'held');
});
test('observer cannot impersonate receipt signer',async()=>{
 const f=await setup(),w=await f.wrapper({observeCommit:p=>f.evidenceObserver('commit',p)});
 assert.equal((await w.run(1,inputs.lookup)).status,'held');assert.equal(f.db.read().state,'held');
});
test('receipt signer cannot impersonate catalog observer',async()=>{
 const f=await setup(),w=await f.wrapper({observeCatalog:p=>f.evidenceReceipt('catalog',p)});
 assert.equal((await w.run(1,inputs.lookup)).status,'held');assert.equal(f.db.read().state,'ready');assert.equal(f.t.rpcCount(),0);
});
for(const [field,value] of [['releaseDigest',hex(1)],['argsDigest',hex(2)],['catalogDigest',hex(3)],['configId','0'.repeat(32)],['pid',0],['login','postgres'],['effective','postgres'],['binding','other'],['operation','settle']]){
 test('signed observer evidence still rejects changed '+field,async()=>{const f=await setup(),c={...f.challenge(1),[field]:value};assert.equal(await prove(f,1,c),null);assert.equal(f.db.read().state,'ready')});
}
for(const [name,mutate] of [['tampered signature',e=>({...e,signature:'0'.repeat(128)})],['wrong nonce',e=>({...e,payload:{...e.payload,challenge:{...e.payload.challenge,nonce:hex(7)}}})],['wrong grant',e=>({...e,payload:{...e.payload,grantDigest:hex(1)}})],['wrong slot',e=>({...e,payload:{...e.payload,slot:2}})]]){
 test(name+' rejected before claim',async()=>{const f=await setup(),c=f.challenge(1),e=await f.observeCatalog({...f.base,slot:1,challenge:c});assert.equal(await f.authority.issue(1,c,mutate(e)),null);assert.equal(f.db.read().state,'ready')});
}
test('expired signed observation rejected',async()=>{const f=await setup(),c=f.challenge(1),now=Date.now();const e=await f.evidenceObserver('catalog',{...f.base,slot:1,challenge:c},{issuedAt:now-6000,expiresAt:now-1000});assert.equal(await f.authority.issue(1,c,e),null);assert.equal(f.db.read().state,'ready')});
test('lost claim acknowledgment withholds proof and preserves claim',async()=>{
 const f=await setup(),store={...f.db.store,claim:async r=>{await f.db.store.claim(r);throw Error('connection lost after commit')}},authority=await makePersistentRpcAuthority({...f.cfg,store});
 const c=f.challenge(1);assert.equal(await authority.issue(1,c,await f.observeCatalog({...f.base,slot:1,challenge:c})),null);assert.equal(f.db.read().state,'held');
});
test('wrong signer cannot create claim',async()=>{const f=await setup();const a=await makePersistentRpcAuthority({...f.cfg,signProof:async()=>('0'.repeat(128))});const c=f.challenge(1);assert.equal(await a.issue(1,c,await f.observeCatalog({...f.base,slot:1,challenge:c})),null);assert.equal(f.db.read().state,'ready')});
test('reject duplicate roles and mismatched manifest',async()=>{const f=await setup();await assert.rejects(makePersistentRpcAuthority({...f.cfg,receiptKeyHex:f.cfg.observerKeyHex}));await assert.rejects(makePersistentRpcAuthority({...f.cfg,manifestDigest:hex(0)}));await assert.rejects(makePersistentRpcAuthority({...f.cfg,mode:'production'}));});
test('duplicate operation arguments cannot be preplanned',async()=>{const f=await setup();assert.throws(()=>snapshotReviewPlan({...f.plan,steps:[f.plan.steps[0],f.plan.steps[0]]}));});
test('same stable scope, new grant cannot claim through existing ledger',async()=>{const f=await setup(),plan={...f.plan,grantDigest:hex(2)},x=await fixtureAuthority(plan,f.db.store,f.t.transports);assert.equal(await prove(x,1),null);assert.equal(f.db.read().state,'ready')});
test('invalid result digest cannot advance a claimed slot',async()=>{const f=await setup();const plan={...f.plan,steps:[{...f.plan.steps[0],resultDigest:hex(0)},f.plan.steps[1]]};const db=memoryStore(plan);const g=await fixtureAuthority(plan,db.store,f.t.transports);assert.equal((await (await g.wrapper()).run(1,inputs.lookup)).status,'held');assert.equal(db.read().state,'held')});
test('commit receipt replay cannot complete a second time',async()=>{const f=await setup(),p=await prove(f,1);const v={status:'fixture-result',result:{requestId:inputs.lookup.requestId,state:'absent'},reviewOnly:true,executionAuthorized:false,activationAuthorized:false,hold:true};const record={...f.base,slot:1,nonce:p.challenge.nonce,challengeDigest:await digestReviewValue(p.challenge),proofDigest:await digestReviewValue(p),resultDigest:await digestReviewValue(v.result)};const e=await f.observeCommit(record);assert.equal(await f.authority.confirm(1,p,v,e),true);assert.equal(await f.authority.confirm(1,p,v,e),false);assert.equal(f.db.read().next,2)});
