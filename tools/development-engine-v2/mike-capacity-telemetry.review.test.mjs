import test from 'node:test';
import assert from 'node:assert/strict';
import {collectMikeCapacity} from './mike-capacity-telemetry.review.mjs';
import {limits} from './mike-capacity.review.mjs';
const now=100000;
function fixture(){const scopes={},readers={};for(const resource of Object.keys(limits)){scopes[resource]='expected';readers[resource]=async()=>({resource,scope:'expected',complete:true,used:1,observedAt:now-10});}return {now,scopes,readers};}
test('collects all five scoped observations',async()=>{const r=await collectMikeCapacity(fixture());assert.equal(r.observedAt,now-10);assert.equal(Object.keys(r.usage).length,5);});
for(const [key,value] of Object.entries({scope:'wrong',complete:false,used:-1,observedAt:0,resource:'wrong'})){
 test('rejects '+key,async()=>{const f=fixture();const old=f.readers.storageBytes;f.readers.storageBytes=async()=>({...await old(),[key]:value});await assert.rejects(collectMikeCapacity(f));});
}
test('rejects missing provider',async()=>{const f=fixture();delete f.readers.requests;await assert.rejects(collectMikeCapacity(f));});
test('rejects provider failure',async()=>{const f=fixture();f.readers.requests=async()=>{throw Error('unavailable')};await assert.rejects(collectMikeCapacity(f));});
