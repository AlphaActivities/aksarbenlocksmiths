import test from 'node:test';
import assert from 'node:assert/strict';
import {proposeAssignment011} from './trusted-runtime/assignment011-proposal.mjs';
const base='6a0fd394602146f3de79e955143d5b39c0c14a5b';
const path='src/admin/Settings.tsx';
const input={base,files:{[path]:'const ready = await worker.ready;'},freePlanConfirmed:true};
const mock=edits=>({run:async()=>({response:JSON.stringify({edits})})});
test('functional anchored proposal',async()=>{const edits=[{before:'await worker.ready',after:'await boundedReady(worker.ready)'}];assert.deepEqual(await proposeAssignment011({...input,ai:mock(edits)}),{base,edits:edits.map(e=>({...e,path}))});});
test('rejects missing anchor',async()=>{await assert.rejects(proposeAssignment011({...input,ai:mock([{before:'absent',after:'x'}])}));});
test('rejects wrong base',async()=>{await assert.rejects(proposeAssignment011({...input,base:'a'.repeat(40),ai:mock([])}));});
test('rejects unconfirmed free plan',async()=>{await assert.rejects(proposeAssignment011({...input,freePlanConfirmed:false,ai:mock([])}));});
test('rejects extra file',async()=>{await assert.rejects(proposeAssignment011({...input,files:{...input.files,'other.ts':'x'},ai:mock([])}));});

import {executeDynamicCandidate} from './trusted-runtime/dynamic-candidate.mjs';
import {allowedPaths} from './batch-001-executor.mjs';
import {readFileSync} from 'node:fs';
test('shared executor passes only present authorized source to proposal',async()=>{
 const approved=JSON.parse(readFileSync(new URL('./requests/assignment011-approval.json',import.meta.url),'utf8'));
 assert.ok(allowedPaths.length>1);
 const stop=new Error('proposal reached');
 let reached=false;
 await assert.rejects(executeDynamicCandidate({manifest:approved,approved,position:1,base,files:input.files,ports:{propose:async args=>{
 assert.deepEqual(args.files,input.files);
 await proposeAssignment011({...args,freePlanConfirmed:true,ai:mock([{before:'await worker.ready',after:'await boundedReady(worker.ready)'}])});
 reached=true;
 throw stop;
 }}}),e=>e===stop);
 assert.equal(reached,true);
});
