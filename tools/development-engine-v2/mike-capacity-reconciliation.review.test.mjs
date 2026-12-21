import test from 'node:test';
import assert from 'node:assert/strict';
import {limits} from './mike-capacity.review.mjs';
import {reconcileMikeCapacity} from './mike-capacity-reconciliation.review.mjs';
const grantDigest='a'.repeat(64), requestId='mike-'+grantDigest;
const estimate=Object.fromEntries(Object.keys(limits).map(k=>[k,1]));
const input={grantDigest,estimate};
const row={requestId,authoritative:true,estimate,state:'held'};
const run=(r,auth=async()=>{})=>reconcileMikeCapacity(input,{lookup:async()=>r,verifyAuthorization:auth});
for(const state of ['held','settled','absent']) test(state+' never launches',async()=>assert.deepEqual(await run({...row,state}),{requestId,state,mayLaunch:false}));
for(const [name,r] of [['missing',null],['wrong identity',{...row,requestId:'other'}],['untrusted',{...row,authoritative:false}],['unknown',{...row,state:'unknown'}],['budget mismatch',{...row,estimate:{...estimate,databaseBytes:2}}]]) test(name,async()=>assert.rejects(run(r)));
test('authorization revoked during lookup',async()=>{let n=0;await assert.rejects(run(row,async()=>{if(++n===2)throw Error('revoked')}),/revoked/)});

test('authorization revoked during absent lookup',async()=>{let n=0;await assert.rejects(run({...row,state:'absent'},async()=>{if(++n===2)throw Error('revoked')}),/revoked/)});
