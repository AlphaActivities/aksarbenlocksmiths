import test from 'node:test';
import assert from 'node:assert/strict';
import {proposeScopedMulti} from './scoped-multi-proposal.mjs';
const base='a'.repeat(40);
const cssAnchor='.c1-launch-bell svg { flex: none; color: #e4c48d; }';
const jsxAnchor='<Bell size={16} aria-hidden="true" /> {attention} need attention';
const approved={client:'mike',batchId:'913',policy:{additionalSpend:0,productionAllowed:false,stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,noLiveCustomerDataWrites:true,autonomousExecutionRequired:true},tasks:[{position:1,dependsOn:[],objective:'Test visual retry',acceptance:'Must pass red and gold independent acceptance',execution:{mode:'scoped-ai-multi',base,targets:[{path:'src/admin/Entrance.tsx',anchor:jsxAnchor,maxReplacementChars:1600},{path:'src/admin/admin.css',anchor:cssAnchor,maxReplacementChars:2000}]}}]};
const files={'src/admin/Entrance.tsx':'before '+jsxAnchor+' after','src/admin/admin.css':'before '+cssAnchor+' after'};
const valid={
 'src/admin/Entrance.tsx':'<span className="c1-launch-bell-icon"><Bell size={26} aria-hidden="true" /><span className="c1-launch-bell-count">{attention > 99 ? "99+" : attention}</span></span><span className="c1-launch-bell-message">{attention} active notifications</span>',
 'src/admin/admin.css':cssAnchor+'\n.c1-launch-bell-icon { position: relative; }\n.c1-launch-bell-icon svg { animation: c1-spin 1.6s ease-in-out infinite; }\n.c1-launch-bell-count { background-color: #a92f30; color: white; position: absolute; }\n.c1-launch-bell-message { border: 1px solid #e4c48d; border-radius: 14px; }'
};
async function propose(replacements){return proposeScopedMulti({ai:{run:async()=>({response:JSON.stringify(replacements)})},freePlanConfirmed:true,approved,position:1,base,files});}
test('valid red badge and gold bell/pill AI output passes deterministic preflight',async()=>{let p=await propose(valid);assert.equal(p.edits.length,2);});
test('original failed Batch912 background inversion rejected before acceptance',async()=>{let wrong=structuredClone(valid);wrong['src/admin/admin.css']=wrong['src/admin/admin.css'].replace('background-color: #a92f30','background-color: #17233a');await assert.rejects(propose(wrong),/preflight/);});
test('AI cannot introduce duplicate outer notification wrapper',async()=>{let wrong=structuredClone(valid);wrong['src/admin/Entrance.tsx']='<span className="c1-launch-bell">'+wrong['src/admin/Entrance.tsx']+'</span>';await assert.rejects(propose(wrong),/preflight/);});
test('AI cannot replace gold SVG rule with dark color',async()=>{let wrong=structuredClone(valid);wrong['src/admin/admin.css']=wrong['src/admin/admin.css'].replace('#e4c48d;','#17233a;');await assert.rejects(propose(wrong),/preflight/);});
test('AI cannot remove gold pill border',async()=>{let wrong=structuredClone(valid);wrong['src/admin/admin.css']=wrong['src/admin/admin.css'].replace('border: 1px solid #e4c48d','border: 1px solid #17233a');await assert.rejects(propose(wrong),/preflight/);});

test('AI autonomously corrects previously rejected red badge on second bounded attempt',async()=>{
 let count=0,secondPrompt='';
 const bad=structuredClone(valid);
 bad['src/admin/admin.css']=bad['src/admin/admin.css'].replace('background-color: #a92f30','background-color: #17233a');
 const ai={run:async(_model,options)=>{
  count++;
  if(count===2)secondPrompt=JSON.stringify(options.messages);
  return {response:JSON.stringify(count===1?bad:valid)};
 }};
 const result=await proposeScopedMulti({ai,freePlanConfirmed:true,approved,position:1,base,files});
 assert.equal(count,2);
 assert.equal(result.edits.length,2);
 assert.match(secondPrompt,/previousAttemptRejected/);
 assert.match(secondPrompt,/gold/);
});
test('bounded autonomous correction refuses all three invalid candidates',async()=>{
 let count=0;
 const bad=structuredClone(valid);
 bad['src/admin/admin.css']=bad['src/admin/admin.css'].replace('background-color: #a92f30','background-color: #17233a');
 const ai={run:async()=>{count++;return {response:JSON.stringify(bad)}}};
 await assert.rejects(proposeScopedMulti({ai,freePlanConfirmed:true,approved,position:1,base,files}),/bounded correction attempts/);
 assert.equal(count,3);
});

test('Mike visual preflight rejects the first Batch913 missing bell animation',async()=>{
 const wrong=structuredClone(valid);
 wrong['src/admin/admin.css']=wrong['src/admin/admin.css'].replace('.c1-launch-bell-icon svg { animation: c1-spin 1.6s ease-in-out infinite; }','');
 await assert.rejects(propose(wrong),/bounded correction attempts.*bell animation missing/);
});
test('Mike visual preflight rejects badge not anchored to relative icon',async()=>{
 const wrong=structuredClone(valid);
 wrong['src/admin/admin.css']=wrong['src/admin/admin.css'].replace('.c1-launch-bell-icon { position: relative; }','.c1-launch-bell-icon {}');
 await assert.rejects(propose(wrong),/bounded correction attempts.*badge overlay positioning missing/);
});
