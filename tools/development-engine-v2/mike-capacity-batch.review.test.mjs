import test from 'node:test';
import assert from 'node:assert/strict';
import { collectMikeCapacityBatch } from './mike-capacity-batch.review.mjs';
import { limits } from './mike-capacity.review.mjs';
const keys=Object.keys(limits), t=Date.UTC(2026,0,1,12), counters=new Set(['requests','workflowSteps','browserMs']);
function fixture({patch={},clock=()=>t}={}){
 const readers={},pinnedSources={};
 for(const resource of keys){
  const provider=resource.endsWith('Bytes')?'fixture-storage':'fixture-runtime';
  pinnedSources[resource]={provider,scopeId:'fixture-account'};
  readers[resource]=async()=>({resource,provider,scopeId:'fixture-account',scope:'account-wide',complete:true,authoritative:true,sampled:false,
  periodStart:counters.has(resource)?Date.UTC(2026,0,1):null,used:100,usedUpperBound:110,observedAt:t,coveredThrough:t-1000,validThrough:t+1000,...patch[resource]});
 }
 return {readers,pinnedSources,now:clock};
}
async function deny(x,reason){const r=await collectMikeCapacityBatch(x);assert.equal(r.readyForLedgerReview,false);assert.equal(r.executionAuthorized,false);assert.equal(r.migrationAuthorized,false);assert.equal(r.reason,reason);assert.equal(r.rows,undefined);}
test('complete upper-bound batch uses conservative common timestamp and grants no authority',async()=>{
 const r=await collectMikeCapacityBatch(fixture());assert.equal(r.readyForLedgerReview,true);assert.equal(r.executionAuthorized,false);assert.equal(r.migrationAuthorized,false);assert.equal(r.rows.length,5);assert(r.rows.every(x=>x.used===110&&x.observedAt===t-1000));assert.equal(r.validThrough,t+1000);assert(Object.isFrozen(r.rows));assert(Object.isFrozen(r.rows[0]));
});
test('missing resource',async()=>{const f=fixture();delete f.readers.browserMs;await deny(f,'configuration');});
test('unknown extra source',async()=>{const f=fixture();f.pinnedSources.extra={};await deny(f,'configuration');});
test('missing pin',async()=>{const f=fixture();f.pinnedSources.requests={provider:'',scopeId:'fixture-account'};await deny(f,'configuration');});
for(const [name,patch] of Object.entries({
 'incorrect resource':{resource:'requests'},'wrong provider':{provider:'not-pinned'},'wrong account':{scopeId:'other'},
 'script scoped data':{scope:'script'},'incomplete data':{complete:false},'not authoritative':{authoritative:false},
 'adaptive sampling':{sampled:true},'unspecified sampling':{sampled:undefined},'wrong window':{periodStart:0},
})) test(name,()=>deny(fixture({patch:{browserMs:patch}}),'unverified browserMs'));
// Different resource value for the incorrect resource test is intentional.
for(const [name,patch] of Object.entries({
 'missing upper bound':{usedUpperBound:undefined},'underestimated upper bound':{usedUpperBound:99},
 'fractional usage':{used:1.5},'negative usage':{used:-1}, 'future observation':{observedAt:t+1},
 'coverage after observation':{coveredThrough:t+1},'stale coverage':{coveredThrough:t-60001},
 'expired guarantee':{validThrough:t-1},'overlong guarantee':{validThrough:t+60001},
 'counter crosses midnight':{coveredThrough:Date.UTC(2025,11,31,23,59,59)},
})) test(name,()=>deny(fixture({patch:{browserMs:patch}}),'invalid coverage browserMs'));
test('over ceiling',()=>deny(fixture({patch:{browserMs:{usedUpperBound:limits.browserMs+1}}}),'ceiling browserMs'));
test('exception is fail closed',async()=>{const f=fixture();f.readers.requests=()=>{throw Error('secret');};await deny(f,'provider unavailable');});
test('first adapter expires before collection finishes',async()=>{let i=0;await deny(fixture({clock:()=>++i===7?t+1001:t}),'expired collection');});
test('clock goes backwards',async()=>{let i=0;await deny(fixture({clock:()=>++i===2?t-1:t}),'clock');});
test('gauge rejects cumulative period',()=>deny(fixture({patch:{storageBytes:{periodStart:0}}}),'unverified storageBytes'));
test('no caller-provided approval or execution port',async()=>{const r=await collectMikeCapacityBatch({...fixture(),execute:()=>{throw Error('must not call');},executionAuthorized:true});assert.equal(r.executionAuthorized,false);});

test('backwards clock between reads',async()=>{let i=0;await deny(fixture({clock:()=>++i===2?t+1:t}),'clock');});
test('crossing UTC day boundary fails even if coverage fresh',async()=>{
 const midnight=Date.UTC(2026,0,2), f=fixture({clock:()=>midnight-1});
 for(const resource of keys) f.readers[resource]=async()=>({resource,provider:f.pinnedSources[resource].provider,scopeId:'fixture-account',scope:'account-wide',complete:true,authoritative:true,sampled:false,periodStart:counters.has(resource)?Date.UTC(2026,0,1):null,used:100,usedUpperBound:110,observedAt:midnight-2,coveredThrough:midnight-2,validThrough:midnight+500});
 let i=0;f.now=()=>++i===7?midnight:midnight-1;await deny(f,'collection window');
});
