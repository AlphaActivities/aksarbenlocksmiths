import test from 'node:test';
import assert from 'node:assert/strict';
import {validateMultiPlan,multiCandidate,assertMultiCandidate} from './approved-ai-multi.mjs';
import {proposeScopedMulti} from './trusted-runtime/scoped-multi-proposal.mjs';

const path='src/admin/main.tsx';
const base='d2486b2cd3b26e17419c1e59a21d6b9cbe0398b4';
const anchor='<Menu aria-hidden="true" />';
const files={[path]:'<button>\\n'+anchor+'\\n</button>'};
const replacement='<span className="c1-luxury-hamburger" aria-hidden="true"><i/><i/><i/></span>';
const plan={mode:'scoped-ai-multi',base,targets:[{path,anchor,maxReplacementChars:500}]};
const policy={additionalSpend:0,productionAllowed:false,noLiveCustomerDataWrites:true,
 stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,autonomousExecutionRequired:true};
const approved={batchId:'002',client:'mike',policy,tasks:[{
 position:1,assignmentId:'011',objective:'Premium private navigation control',
 acceptance:'Independent responsive browser test of open and close',
 dependsOn:[],execution:plan
}]};

test('signed Batch 002 context permits only its two authorized files',()=>{
 assert.equal(validateMultiPlan(plan,approved,1),plan);
 assert.throws(()=>validateMultiPlan(plan),/Legacy multi-file target unavailable/);
 assert.throws(()=>validateMultiPlan(plan,{...approved,batchId:'901'},1));
 assert.throws(()=>validateMultiPlan(plan,{...approved,policy:{...policy,productionAllowed:true}},1));
 assert.throws(()=>validateMultiPlan(plan,{...approved,client:'juan'},1));
});
test('the original legacy validator still rejects unrelated paths even with Batch 002 approval',()=>{
 const other={...plan,targets:[{...plan.targets[0],path:'netlify/functions/crm.mjs'}]};
 assert.throws(()=>validateMultiPlan(other,approved,1),/outside independently approved/);
});
test('multi-candidate builder and verifier carry approved Batch 002 context end to end',()=>{
 const candidate=multiCandidate({plan,base,files,replacements:{[path]:replacement},approved,position:1});
 assert.equal(candidate[path],files[path].replace(anchor,replacement));
 assert.equal(assertMultiCandidate({plan,base,files,candidate,approved,position:1}),true);
 assert.throws(()=>multiCandidate({plan,base,files,replacements:{[path]:replacement}}));
 assert.throws(()=>assertMultiCandidate({plan,base,files,candidate}));
});
test('scoped AI proposal is accepted only with the independently authorized Batch 002 plan',async()=>{
 let calls=0;
 const ai={run:async(_model,prompt)=>{
  calls++;
  assert.equal(prompt.max_tokens,1024);
  return {response:JSON.stringify({[path]:replacement})};
 }};
 const output=await proposeScopedMulti({ai,freePlanConfirmed:true,approved,position:1,base,files});
 assert.equal(calls,1);
 assert.deepEqual(output.edits,[{path,before:anchor,after:replacement}]);
 await assert.rejects(proposeScopedMulti({
  ai:{run:async()=>{throw Error('must not infer');}},freePlanConfirmed:true,
  approved:{...approved,policy:{...policy,additionalSpend:10}},
  position:1,base,files
 }));
});
