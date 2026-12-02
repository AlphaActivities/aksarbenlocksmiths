import test from 'node:test';
import assert from 'node:assert/strict';
import { proposeSmokeComment, validateSmokeComment } from './batch-901-proposal.mjs';
const path = 'src/admin/Settings.tsx';
const source = 'a'.repeat(300) + '\n';
const input = {freePlanConfirmed:true,base:'a'.repeat(40),files:{[path]:source}};
test('AI output is used in a comment only', async () => {
 let calls=0;
 const p=await proposeSmokeComment({...input,ai:{run:async()=>{calls++;return {response:'Test notifications at three viewport widths.'};}}});
 assert.equal(calls,1);
 assert.equal(p.base,input.base);
 assert.equal(p.edits.length,1);
 assert.equal(p.edits[0].path,path);
 assert.equal(p.edits[0].after,p.edits[0].before+'\n// Test notifications at three viewport widths.\n');
});
test('reject unsafe model output',async()=>{
 for(const response of ['hello\nalert(1)','/* injected */','<script>','a'.repeat(121),'','short','hello\\u000a']){
  await assert.rejects(proposeSmokeComment({...input,ai:{run:async()=>({response})}}));
 }
});
test('reject inference without confirmed free plan',async()=>{
 await assert.rejects(proposeSmokeComment({...input,freePlanConfirmed:false,ai:{run:async()=>{throw Error('unexpected call');}}}),/Free AI binding/);
});
test('reject ambiguous anchor',async()=>{
 const tail='a'.repeat(255)+'\n';
 await assert.rejects(proposeSmokeComment({...input,files:{[path]:tail+tail},ai:{run:async()=>({response:'Valid smoke test.'})}}),/Ambiguous/);
});
test('reject nonstring output',()=>assert.throws(()=>validateSmokeComment({})));
