import test from 'node:test';
import assert from 'node:assert/strict';
import {ports} from './mike-runtime-identity.review.mjs';
import {makeFixedRpcReview,reviewOperationNames} from './mike-fixed-rpc-mediation.review.mjs';
import {catalog,fixtureConfig,inputs,requestId,hex} from './mike-fixed-rpc-mediation.fixture.mjs';
const expected=[0,1,1,1,2,2,3,4];
function transport(options={}){
 const calls=[];
 const transports=Object.fromEntries(ports.map((p,i)=>[p.binding,async cb=>{
  let reads=0;
  const v=await cb(async(sql,args)=>{
   calls.push({i,sql,args});
   if(sql.startsWith('SET LOCAL'))return [];
   if(sql.includes('FROM (WITH ids AS')){reads++;return [{pid:options.switchPid&&reads===2?44:43,catalog:options.catalog?options.catalog(catalog(p),reads):catalog(p)}]}
   assert.match(sql,/CASE WHEN session_user::text=\$1::text AND current_user::text=\$2::text AND pg_catalog.pg_backend_pid\(\)=\$3::integer THEN/);
   assert.deepEqual(args.slice(0,3),[p.login,p.effective,43]);
   return [{login:options.wrongResult?'wrong':p.login,effective:p.effective,pid:43,result:options.result!==undefined?options.result:sql.includes('.lookup(')?{requestId,state:'absent'}:true}];
  });
  if(options.commitFail)throw Error('unknown commit');
  if(options.replacedResult)return {...v};
  return v;
 }]));
 return {transports,calls};
}
for(const [i,name] of reviewOperationNames.entries())test(name+' fixed routing, bound parameters, proof and hold',async()=>{
 const t=transport();const m=await makeFixedRpcReview(await fixtureConfig(t.transports));
 const res=await m[name](inputs[name]);assert.equal(res.status,'fixture-result');assert.equal(res.executionAuthorized,false);assert.equal(res.activationAuthorized,false);assert.equal(res.hold,true);
 assert.equal(t.calls.length,8);assert.ok(t.calls.every(c=>c.i===expected[i]));assert.ok(t.calls.every(c=>!c.sql.includes(requestId)));assert.equal(t.calls.at(-1).args.length>=4,true);
});
for(const name of reviewOperationNames)test(name+' rejects extra properties',async()=>{
 const t=transport(),m=await makeFixedRpcReview(await fixtureConfig(t.transports));
 assert.equal((await m[name]({...inputs[name],sql:'SELECT 1'})).status,'invalid');assert.equal(t.calls.length,0);
});
for(const [label,input] of [['wrong request',{requestId:"mike-' OR 1=1"}],['inherited input',Object.create({requestId})],['accessor input',Object.defineProperty({},'requestId',{enumerable:true,get(){throw Error('no read')}})]])test(label,async()=>{
 const t=transport(),m=await makeFixedRpcReview(await fixtureConfig(t.transports));
 assert.equal((await m.lookup(input)).status,'invalid');assert.equal(t.calls.length,0);
});
for(const [label,opts] of [['PUBLIC TEMP',{catalog:c=>({...c,loginTemp:true})}],['role swap',{catalog:c=>({...c,currentUser:'postgres'})}],['backend swap',{switchPid:true}],['ACL drift',{catalog:(c,n)=>n===2?{...c,effectiveTemp:true}:c}],['wrong response identity',{wrongResult:true}],['unknown commit',{commitFail:true}],['replaced transaction result',{replacedResult:true}],['invalid result shape',{result:'true'}]])test(label+' holds and poisons',async()=>{
 const t=transport(opts),m=await makeFixedRpcReview(await fixtureConfig(t.transports));
 assert.equal((await m.reserve(inputs.reserve)).status,'uncertain');const n=t.calls.length;assert.equal((await m.reserve(inputs.reserve)).status,'held');assert.equal(t.calls.length,n);
});
for(const [label,change] of [['stale',p=>({...p,issuedAt:p.issuedAt-10000,expiresAt:p.expiresAt-10000})],['long expiry',p=>({...p,expiresAt:p.expiresAt+60000})],['nonce',p=>({...p,challenge:{...p.challenge,nonce:hex(0)}})],['operation',p=>({...p,challenge:{...p.challenge,operation:'settle'}})],['arguments',p=>({...p,challenge:{...p.challenge,argsDigest:hex(0)}})],['catalog',p=>({...p,challenge:{...p.challenge,catalogDigest:hex(0)}})],['binding',p=>({...p,challenge:{...p.challenge,configId:'0'.repeat(32)}})]])test('signed but incorrect '+label+' rejected before RPC',async()=>{
 const t=transport(),m=await makeFixedRpcReview(await fixtureConfig(t.transports,change));
 assert.equal((await m.reserve(inputs.reserve)).status,'uncertain');assert.equal(t.calls.length,6);
});
test('tampered signature',async()=>{
 const t=transport(),c=await fixtureConfig(t.transports),issuer=c.issueProof;
 c.issueProof=async ch=>({...await issuer(ch),signature:'0'.repeat(128)});
 const m=await makeFixedRpcReview(c);assert.equal((await m.reserve(inputs.reserve)).status,'uncertain');assert.equal(t.calls.length,6);
});
test('denied mutation freezes subsequent calls',async()=>{
 const t=transport({result:false}),m=await makeFixedRpcReview(await fixtureConfig(t.transports));
 assert.equal((await m.reserve(inputs.reserve)).status,'denied');assert.equal((await m.lookup(inputs.lookup)).status,'held');assert.equal(t.calls.length,8);
});
test('duplicate mutation is never retried',async()=>{
 const t=transport(),m=await makeFixedRpcReview(await fixtureConfig(t.transports));
 assert.equal((await m.reserve(inputs.reserve)).status,'fixture-result');assert.equal((await m.reserve(inputs.reserve)).status,'uncertain');assert.equal(t.calls.length,8);
});
test('single concurrent operation and twelve call ceiling',async()=>{
 const t=transport(),m=await makeFixedRpcReview(await fixtureConfig(t.transports));
 const [a,b]=await Promise.all([m.lookup(inputs.lookup),m.lookup(inputs.lookup)]);assert.equal(a.status,'fixture-result');assert.equal(b.status,'held');
 for(let i=0;i<11;i++)assert.equal((await m.lookup(inputs.lookup)).status,'fixture-result');
 assert.equal((await m.lookup(inputs.lookup)).status,'held');assert.equal(t.calls.length,96);
});
test('reject production mode, duplicate transport, wrong pinned key',async()=>{
 const t=transport(),c=await fixtureConfig(t.transports);
 await assert.rejects(makeFixedRpcReview({...c,mode:'live'}));
 await assert.rejects(makeFixedRpcReview({...c,keyFingerprint:hex(0)}));
 await assert.rejects(makeFixedRpcReview({...c,transports:Object.fromEntries(ports.map(p=>[p.binding,t.transports[ports[0].binding]]))}));
});
test('reject invalid numeric caps, slot, proof fields',async()=>{
 const t=transport(),m=await makeFixedRpcReview(await fixtureConfig(t.transports));
 for(const [name,inp] of [['reserve',{...inputs.reserve,estimate:{...inputs.reserve.estimate,browserMs:480001}}],['debitOnce',{...inputs.debitOnce,slot:13}],['attestTerminal',{...inputs.attestTerminal,sessionHash:hex(1)}],['publishBatch',{...inputs.publishBatch,validThrough:inputs.publishBatch.observedAt+60001}]]){
  assert.equal((await m[name](inp)).status,'invalid');
 }
 assert.equal(t.calls.length,0);
});
