import test from 'node:test';
import assert from 'node:assert/strict';
import {makeMikeEvidenceRuntimeExport} from './mike-evidence-runtime-export.mjs';
class Entry { constructor(env){this.env=env;} }
test('combined export never opens runtime while disabled',async()=>{
 let calls=0;
 const Worker=makeMikeEvidenceRuntimeExport(Entry,async()=>{calls++;throw Error('unexpected');});
 for(const env of [{},{ALPHA_V2_MIKE_EVIDENCE_ENABLED:'0'}]) await assert.rejects(new Worker(env).run({},{}),/execution disabled/);
 assert.equal(calls,0);
});
test('enabled combined export propagates runtime failure',async()=>{
 let calls=0;
 const Worker=makeMikeEvidenceRuntimeExport(Entry,async()=>{calls++;throw Error('runtime unavailable');});
 await assert.rejects(new Worker({ALPHA_V2_MIKE_EVIDENCE_ENABLED:'1'}).run({},{}),/runtime unavailable/);
 assert.equal(calls,1);
});
test('combined export rejects missing dependencies',()=>{
 assert.throws(()=>makeMikeEvidenceRuntimeExport(Entry,null),TypeError);
 assert.throws(()=>makeMikeEvidenceRuntimeExport(null,()=>{}),TypeError);
});
