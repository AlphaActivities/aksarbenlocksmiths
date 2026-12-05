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

test('accepts exact JSON fence',async()=>{const edits=[{before:'await worker.ready',after:'await boundedReady(worker.ready)'}];const ai={run:async()=>({response:'\x60\x60\x60json\n'+JSON.stringify({edits})+'\n\x60\x60\x60'})};assert.deepEqual(await proposeAssignment011({...input,ai}),{base,edits:edits.map(e=>({...e,path}))});});
test('rejects prose around JSON fence',async()=>{const ai={run:async()=>({response:'Here is JSON:\n\x60\x60\x60json\n{}\n\x60\x60\x60'})};await assert.rejects(proposeAssignment011({...input,ai}));});

test('pinned readiness anchor supplied verbatim',async()=>{const anchor='const registration = await navigator.serviceWorker.ready;';const files={[path]:anchor};const ai={run:async(model,args)=>{assert.equal(JSON.parse(args.messages[1].content).exactAnchor,anchor);return {response:JSON.stringify({edits:[{before:anchor,after:'const registration = await boundedReady();'}]})};}};assert.equal((await proposeAssignment011({...input,files,ai})).edits[0].before,anchor);});
test('rejects alternate anchor when readiness statement exists',async()=>{const files={[path]:'const registration = await navigator.serviceWorker.ready;'};await assert.rejects(proposeAssignment011({...input,files,ai:mock([{before:'navigator.serviceWorker.ready',after:'boundedReady()'}])}),/Expected exact readiness anchor/);});

test('rejects registration scoped inside replacement block',async()=>{const anchor='const registration = await navigator.serviceWorker.ready;';await assert.rejects(proposeAssignment011({...input,files:{[path]:anchor},ai:mock([{before:anchor,after:'{ const registration = await boundedReady(); }'}])}),/Repair must preserve outer registration declaration/);});
