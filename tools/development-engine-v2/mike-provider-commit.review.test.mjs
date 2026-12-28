import test from 'node:test';
import assert from 'node:assert/strict';
import {makeProviderObserver,makeProviderAudit,observerQuery,providerEvidenceBytes} from './mike-provider-commit.review.mjs';
const h=c=>c.repeat(64);
export const ticket=Object.freeze({scope:'mike:8019:disposable',grantDigest:h('a'),manifestDigest:h('b'),releaseDigest:h('c'),slot:1,nonce:h('d'),challengeDigest:h('e'),proofDigest:h('f')});
const hex=b=>Buffer.from(b).toString('hex');
export async function keys(){
 const k=await crypto.subtle.generateKey('Ed25519',true,['sign','verify']);
 return {mode:'disposable-fixture-only',publicKeyHex:hex(await crypto.subtle.exportKey('raw',k.publicKey)),sign:async b=>hex(await crypto.subtle.sign('Ed25519',k.privateKey,b))};
}
const row={login:'mike_provider_fixture_observer',effective:'mike_provider_fixture_observer',database:'postgres',readonly:'on',observation:{...ticket,effectValue:1,txid:'123',recordedAtMs:Date.now()-100}};
test('independent observer reads only the fixed SQL and exact parameters',async()=>{
 const k=await keys(),observe=await makeProviderObserver({...k,readOnlyTransaction:async(sql,args)=>{assert.equal(sql,observerQuery);assert.deepEqual(args,Object.values(ticket).slice(1));return [row]}});
 const audit=await makeProviderAudit(k),e=await observe(ticket);
 assert.ok(e);assert.deepEqual(await audit(ticket,e),{status:'fixture-commit-observed',hold:true,reviewOnly:true,retry:false,executionAuthorized:false,activationAuthorized:false});
 assert.equal((await audit(ticket,null)).status,'unresolved');
 assert.equal((await audit({...ticket,nonce:h('0')},e)).status,'unresolved');
 assert.equal((await audit(ticket,{...e,payload:{...e.payload,txid:'124'}})).status,'unresolved');
 assert.equal((await (await makeProviderAudit(await keys()))(ticket,e)).status,'unresolved');
});
for(const [name,patch] of Object.entries({missing:{observation:null},wrongLogin:{login:'postgres'},wrongRole:{effective:'postgres'},wrongDB:{database:'other'},writeTx:{readonly:'off'},nonceMismatch:{observation:{...row.observation,nonce:h('0')}},negativeEffect:{observation:{...row.observation,effectValue:0}},invalidTx:{observation:{...row.observation,txid:'unknown'}},future:{observation:{...row.observation,recordedAtMs:Date.now()+999999}},extra:{extra:true}})){
 test('reject '+name,async()=>{
  const k=await keys(),observe=await makeProviderObserver({...k,sign:()=>{throw Error('must not sign')},readOnlyTransaction:async()=>[{...row,...patch}]});
  assert.equal(await observe(ticket),null);
 });
}
test('invalid tickets, duplicate/absent rows, transport error, invalid signer and wrong mode',async()=>{
 const k=await keys();
 for(const readOnlyTransaction of [async()=>[],async()=>[row,row],async()=>{throw Error('connection lost')}])assert.equal(await (await makeProviderObserver({...k,readOnlyTransaction}))(ticket),null);
 const observe=await makeProviderObserver({...k,readOnlyTransaction:async()=>[row]});
 for(const bad of [{...ticket,scope:'mike:8019'}, {...ticket,slot:2},{...ticket,extra:true},null])assert.equal(await observe(bad),null);
 assert.equal(await (await makeProviderObserver({...k,sign:async()=>h('0')+h('0'),readOnlyTransaction:async()=>[row]}))(ticket),null);
 await assert.rejects(makeProviderObserver({...k,mode:'live',readOnlyTransaction:async()=>[row]}));
 await assert.rejects(makeProviderAudit({...k,mode:'live'}));
});
test('signed future or malformed evidence still rejected',async()=>{
 const k=await keys(),audit=await makeProviderAudit(k),payload={...row.observation};
 for(const at of [payload.recordedAtMs-1,Date.now()+100000]){
  const e={payload,observedAt:at,signature:await k.sign(providerEvidenceBytes(payload,at))};
  assert.equal((await audit(ticket,e)).status,'unresolved');
 }
});
