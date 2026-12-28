import test from 'node:test';
import assert from 'node:assert/strict';
import {makeActualLedgerAudit,makeActualLedgerObserver,queries} from './mike-real-ledger-observation.review.mjs';
const h=c=>c.repeat(64),base={scope:'mike:8019:disposable',releaseDigest:h('a'),proofDigest:h('b')};
const debit={...base,kind:'debit',grantDigest:h('c'),manifestDigest:h('d'),slot:1,operationDigest:h('e'),budget:[1,2,3,4,1000,6,7]};
const res={...base,kind:'reservation',requestId:'mike-'+h('f'),estimate:{databaseBytes:1,storageBytes:1,requests:1,workflowSteps:1,browserMs:1},batchId:h('c'),pin:h('d')};
const drow={grantDigest:debit.grantDigest,manifestDigest:debit.manifestDigest,slot:1,operationDigest:debit.operationDigest,budget:debit.budget,requestId:'mike-pilot-'+debit.grantDigest+'-1',outcome:null,terminalDigest:null};
const rrow={requestId:res.requestId,estimate:res.estimate,batchId:res.batchId,pin:res.pin,state:'held',terminalDigest:null};
const identity={login:'mike_real_ledger_observer_fixture',effective:'mike_real_ledger_observer_fixture',database:'postgres',readonly:'on'};
const fixture=async(read)=>{
 const k=await crypto.subtle.generateKey('Ed25519',true,['sign','verify']);
 const cfg={mode:'disposable-fixture-only',publicKeyHex:Buffer.from(await crypto.subtle.exportKey('raw',k.publicKey)).toString('hex')};
 let signs=0,calls=0;
 const collect=await makeActualLedgerObserver({...cfg,readOnlyTransaction:async(q,a)=>{calls++;return read(q,a)},sign:async b=>{signs++;return Buffer.from(await crypto.subtle.sign('Ed25519',k.privateKey,b)).toString('hex')}});
 return {cfg,collect,audit:await makeActualLedgerAudit(cfg),counts:()=>[calls,signs]};
};
for(const [t,row] of [[debit,drow],[res,rrow]])test('exact '+t.kind+' readback only, never releases hold',async()=>{
 const f=await fixture((q,a)=>{assert.equal(q,queries[t.kind]);assert.equal(a.length,t.kind==='debit'?5:4);return [{...identity,evidence:row}]});
 const e=await f.collect(t);assert.ok(e);
 const v=await f.audit(t,e);assert.equal(v.status,t.kind==='debit'?'persistent-debit-observed':'persistent-reservation-observed');
 assert.equal(v.hold,true);
 for(const k of ['retry','releaseAuthorized','executionAuthorized','activationAuthorized','terminalProof','advanceAuthorized'])assert.equal(v[k],false);
 assert.deepEqual(f.counts(),[1,1]);
 assert.equal((await f.audit({...t,proofDigest:h('0')},e)).status,'unresolved');
 assert.equal((await f.audit(t,{...e,signature:h('0')+h('0')})).status,'unresolved');
 assert.equal((await f.audit(t,{...e,observedAt:Date.now()+60000})).status,'unresolved');
});
for(const [name,reply] of Object.entries({missing:[],duplicate:[{...identity,evidence:drow},{...identity,evidence:drow}],wrongLogin:[{...identity,login:'postgres',evidence:drow}],wrongRole:[{...identity,effective:'postgres',evidence:drow}],writable:[{...identity,readonly:'off',evidence:drow}],wrongDb:[{...identity,database:'other',evidence:drow}],absent:[{...identity,evidence:null}],wrongBudget:[{...identity,evidence:{...drow,budget:[1,2,3,4,999,6,7]}}],terminal:[{...identity,evidence:{...drow,outcome:'success',terminalDigest:h('f')}}],wrongManifest:[{...identity,evidence:{...drow,manifestDigest:h('0')}}]}))test('reject '+name+' before signing',async()=>{
 const f=await fixture(()=>reply);assert.equal(await f.collect(debit),null);assert.deepEqual(f.counts(),[1,0]);
});
test('reject wrong scope, malformed resource budgets and extra fields before querying',async()=>{
 const f=await fixture(()=>[{...identity,evidence:drow}]);
 for(const t of [{...debit,scope:'mike:8020:disposable'},{...debit,budget:[1,2,3,4,120001,6,7]},{...debit,budget:[1,2,3,4,1000,6,-1]},{...debit,extra:true},{...res,estimate:{...res.estimate,requests:0}},{...res,requestId:'other'}])assert.equal(await f.collect(t),null);
 assert.deepEqual(f.counts(),[0,0]);
 await assert.rejects(makeActualLedgerAudit({...f.cfg,mode:'live'}),/fixture only/);
});
