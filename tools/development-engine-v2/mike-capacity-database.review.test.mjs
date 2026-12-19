import test from 'node:test';
import assert from 'node:assert/strict';
import {makeMikeCapacityReservation} from './mike-capacity-database.review.mjs';
const id='mike-'+'a'.repeat(64);
const estimate={databaseBytes:1,storageBytes:2,requests:3,workflowSteps:4,browserMs:5};
for(const allowed of [true,false]) test('returns database decision '+allowed,async()=>{
 const reserve=makeMikeCapacityReservation(async(strings,...args)=>{
 assert.match(strings.join('?'),/reserve_mike_capacity/);
 assert.deepEqual(args,[id,JSON.stringify(estimate)]);
 return [{allowed}];
 });
 assert.equal(await reserve(id,estimate),allowed);
});
test('rejects invalid identity before query',async()=>{
 await assert.rejects(makeMikeCapacityReservation(()=>assert.fail('query'))('bad',estimate));
});
for(const rows of [null,[],[{allowed:'true'}],[{allowed:true},{allowed:false}]]) test('rejects ambiguous result '+JSON.stringify(rows),async()=>{
 await assert.rejects(makeMikeCapacityReservation(async()=>rows)(id,estimate));
});
test('propagates database failure',async()=>assert.rejects(makeMikeCapacityReservation(async()=>{throw Error('offline')})(id,estimate),/offline/));
test('requires database port',()=>assert.throws(()=>makeMikeCapacityReservation(null)));
