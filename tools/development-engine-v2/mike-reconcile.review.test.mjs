import test from 'node:test';
import assert from 'node:assert/strict';
import {makeReconciler,observationSql} from './mike-reconcile.review.mjs';
import {fixtureAuthority,reviewFixturePlan,memoryStore} from './mike-persistent-rpc-proof.fixture.mjs';
import {digestReviewValue} from './mike-fixed-rpc-mediation.review.mjs';
const plan=await reviewFixturePlan(),f=await fixtureAuthority(plan,memoryStore(plan).store,{});
const attempt={...f.base,slot:1,nonce:'a'.repeat(64),challengeDigest:'b'.repeat(64),proofDigest:'c'.repeat(64)};
const payload={...attempt,resultDigest:plan.steps[0].resultDigest};
const now=Date.now();
const signed=await f.evidenceReceipt('commit',payload,{issuedAt:now-10000,expiresAt:now-6000});
const row={...payload,receiptDigest:await digestReviewValue(signed),state:'ready',position:2,total:2};
const setup=async (readOnlyTransaction,patch={})=>makeReconciler({...f.cfg,readOnlyTransaction,...patch});
async function check({patch={},a=attempt,e=signed,expected='unresolved',read,config}){
 const audit=await setup(read||((sql,args)=>{
  assert.equal(sql,observationSql);assert.deepEqual(args,Object.values(attempt).slice(1));return [{observation:{...row,...patch}}]
 }),config);
 const result=await audit(a,e);
 assert.deepEqual(result,{status:expected,hold:true,reviewOnly:true,retry:false,executionAuthorized:false,activationAuthorized:false});
}
test('expired authentic receipt is historical evidence only',()=>check({expected:'historical-receipt-matched'}));
test('later held slot preserves earlier receipt',()=>check({patch:{state:'held'},expected:'historical-receipt-matched'}));
test('claim acknowledgement lost',()=>check({patch:{receiptDigest:null,state:'held',position:1},e:null,expected:'claim-held'}));
test('finish lost before commit retains hold',()=>check({patch:{receiptDigest:null,state:'held',position:1},expected:'claim-held'}));
for(const k of Object.keys(row))test('ledger mismatch '+k,()=>check({patch:{[k]:'invalid'}}));
for(const k of Object.keys(attempt))test('wrong attempt '+k,()=>check({a:{...attempt,[k]:'invalid'}}));
for(const [k,e] of Object.entries({unsigned:null,signature:{...signed,signature:'0'.repeat(128)},wrongResult:{...signed,payload:{...payload,resultDigest:'1'.repeat(64)}},extra:{...signed,extra:true},future:await f.evidenceReceipt('commit',payload,{issuedAt:now+60000,expiresAt:now+64000})}))test(k,()=>check({e}));
for(const [k,read] of Object.entries({timeout:()=>{throw Error('lost')},absent:()=>[{observation:null}],empty:()=>[],multiple:()=>[{observation:row},{observation:row}]}))test(k,()=>check({read}));
test('different pinned key',()=>check({config:{receiptKeyHex:f.cfg.observerKeyHex}}));
test('live mode rejected',()=>assert.rejects(setup(()=>[],{mode:'live'})));
test('manifest drift rejected',()=>assert.rejects(setup(()=>[],{manifestDigest:'f'.repeat(64)})));
