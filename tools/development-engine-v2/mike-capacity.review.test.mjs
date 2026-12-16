import test from 'node:test';
import assert from 'node:assert/strict';
import {assessCapacity,limits} from './mike-capacity.review.mjs';
const zero=()=>Object.fromEntries(Object.keys(limits).map(k=>[k,0]));
const fixture=()=>({usage:zero(),reserved:zero(),estimate:zero(),now:100000,observedAt:99000});
test('admits known bounded usage',()=>assert.equal(assessCapacity(fixture()).allowed,true));
for(const key of Object.keys(limits)){
 test('enforces '+key,()=>{const f=fixture();f.usage[key]=limits[key]-1;f.reserved[key]=1;assert.equal(assessCapacity(f).allowed,true);f.estimate[key]=1;assert.equal(assessCapacity(f).allowed,false);});
 test('rejects unknown '+key,()=>{const f=fixture();delete f.usage[key];assert.equal(assessCapacity(f).allowed,false);});
}
test('rejects stale telemetry',()=>assert.equal(assessCapacity({...fixture(),observedAt:0}).allowed,false));
test('rejects future telemetry',()=>assert.equal(assessCapacity({...fixture(),observedAt:100001}).allowed,false));
test('rejects negative reservation',()=>{const f=fixture();f.reserved.requests=-1;assert.equal(assessCapacity(f).allowed,false);});
