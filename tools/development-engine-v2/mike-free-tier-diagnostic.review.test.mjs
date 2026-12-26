import assert from 'node:assert/strict';
import test from 'node:test';
import { alphaDev,inspectMikeFreeTierSnapshot,classifyMikeProviderStop } from './command-center/mike-free-tier-diagnostic.review.mjs';
const now=Date.UTC(2026,11,26);
const fixture=()=>({organization:{id:alphaDev.organizationId,plan:'free',tier:'tier_free'},
 projects:{organizationId:alphaDev.organizationId,complete:true,items:[{id:alphaDev.projectId,status:'ACTIVE_HEALTHY'}]},
 catalog:{projectId:alphaDev.projectId,observedAt:now-1000,databaseBytes:13956787,storageBytes:147313,objectCount:6,unknownSizes:0},now});
function forbidden(r){
 for(const key of ['executionAuthorized','migrationAuthorized','ledgerPublicationAuthorized','providerQuotaVerified','automaticRetry','settlementAuthorized'])
  assert.equal(r[key],false,key);
}
test('exact Alpha Dev snapshot reports usage without admission',()=>{const r=inspectMikeFreeTierSnapshot(fixture());forbidden(r);assert.equal(r.snapshotWithinInternalCaps,true);assert.deepEqual(r.rows.map(x=>x.bytes),[13956787,147313]);assert.deepEqual(r.rows.map(x=>x.publishedAllowanceBytes),[500000000,1000000000]);assert.ok(Object.isFrozen(r.rows));});
for(const [name,change] of Object.entries({
 'paid plan':x=>x.organization.plan='pro','wrong tier':x=>x.organization.tier='tier_pro',
 'wrong organization':x=>x.organization.id='other','missing org':x=>delete x.organization,
 'wrong list scope':x=>x.projects.organizationId='other',
 'incomplete list':x=>x.projects.complete=false,'extra project':x=>x.projects.items.push({id:'other'}),
 'wrong project':x=>x.projects.items[0].id='other','paused project':x=>x.projects.items[0].status='INACTIVE',
 'catalog scope mismatch':x=>x.catalog.projectId='other',
 'stale snapshot':x=>x.catalog.observedAt=now-60001,'future snapshot':x=>x.catalog.observedAt=now+1,
 'unknown size':x=>x.catalog.unknownSizes=1,'negative bytes':x=>x.catalog.storageBytes=-1,
 'fractional bytes':x=>x.catalog.databaseBytes=1.5,'unsafe bytes':x=>x.catalog.databaseBytes=Number.MAX_SAFE_INTEGER+1,
 'missing bytes':x=>delete x.catalog.storageBytes,'contradictory zero count':x=>x.catalog.objectCount=0,
 'database cap':x=>x.catalog.databaseBytes=400000000,'storage cap':x=>x.catalog.storageBytes=800000000
})) test('refuses '+name,()=>{const x=fixture();change(x);const r=inspectMikeFreeTierSnapshot(x);forbidden(r);assert.equal(r.snapshotWithinInternalCaps,false);});
for(const [provider,status,code,reason] of [
 ['supabase',402,null,'supabase fair use restriction'],['supabase',500,'25006','supabase database write unavailable'],
 ['supabase',500,'53100','supabase database write unavailable'],['supabase',429,null,'supabase rate limit'],
 ['cloudflare',503,1027,'cloudflare worker daily request limit'],['cloudflare',429,null,'cloudflare rate or browser limit'],
 ['cloudflare',500,null,'ambiguous provider outcome'],['other',402,null,'ambiguous provider outcome'],
 ['cloudflare',200,null,'ambiguous provider outcome'],['cloudflare',499,null,'ambiguous provider outcome']
]) test('hold on '+provider+' '+status+' '+code,()=>{const r=classifyMikeProviderStop({provider,status,code});forbidden(r);assert.equal(r.reason,reason);assert.equal(r.holdReservation,true);assert.equal(r.requiresIndependentTerminalEvidence,true);});
test('omitted or malformed observation never proves capacity',()=>{forbidden(inspectMikeFreeTierSnapshot());forbidden(inspectMikeFreeTierSnapshot({catalog:null}));});

test('null input stays safely denied',()=>{forbidden(inspectMikeFreeTierSnapshot(null));const r=classifyMikeProviderStop(null);forbidden(r);assert.equal(r.holdReservation,true);});
