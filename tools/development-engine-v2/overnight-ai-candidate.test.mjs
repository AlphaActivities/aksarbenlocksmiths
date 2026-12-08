import test from 'node:test';
import assert from 'node:assert/strict';
import {createOvernightAIProposal,validateOvernightAICandidate} from './overnight-ai-candidate.mjs';
const before='const menuOpen = false;';
const after='const menuOpen = true;';
const snapshots=[{path:'src/admin/main.tsx',excerpt:'function SiteMenu() {\n  '+before+'\n  return null;\n}'}];
const authority={verified:true,manifestDigest:'a'.repeat(64),allowedPaths:['src/admin/main.tsx','src/admin/admin.css'],
 productionAllowed:false,additionalSpend:0};
const proposal={edits:[{path:'src/admin/main.tsx',before,after}]};
const objective='Improve the private admin menu for mobile navigation';
const model='@cf/meta/llama-3.1-8b-instruct';
function mock(){
 const requests=[],ai={run:async (selectedModel,input)=>{
  requests.push({selectedModel,input});return {response:JSON.stringify(proposal)}
 }};
 return {ai,requests};
}
test('real AI port can create a bounded untrusted proposal with a vetted source anchor',async()=>{
 const m=mock(),propose=createOvernightAIProposal({ai:m.ai,freePlanConfirmed:true,model});
 const result=await propose({objective,snapshots,authority});
 assert.equal(result.status,'untrusted-proposal');
 assert.deepEqual(result.proposal,proposal);
 assert.equal(result.modelCalls,1);
 assert.equal(m.requests.length,1);
 assert.equal(m.requests[0].selectedModel,model);
});
test('one isolated model repair uses independent feedback but never releases itself',async()=>{
 const m=mock(),propose=createOvernightAIProposal({ai:m.ai,freePlanConfirmed:true,model,maxCalls:2});
 const first=await propose({objective,snapshots,authority});
 const second=await propose({objective,snapshots,authority,feedback:'Independently verified compiler error in the private sandbox'});
 assert.equal(first.status,'untrusted-proposal');
 assert.equal(second.status,'untrusted-proposal');
 assert.equal(second.modelCalls,2);
 await assert.rejects(propose({objective,snapshots,authority}),/request rejected/);
});
test('cannot invoke a model without explicitly confirmed bounded capacity',()=>{
 assert.throws(()=>createOvernightAIProposal({ai:mock().ai,freePlanConfirmed:false,model}),/capacity/);
 assert.throws(()=>createOvernightAIProposal({ai:mock().ai,freePlanConfirmed:true,model,maxCalls:300}),/capacity/);
});
test('reject new file paths, hidden credentials, network overrides, extra fields and duplicate edits',()=>{
 const bad=[
  {edits:[{path:'src/admin/other.tsx',before,after}]},
  {edits:[{path:'netlify/functions/prod.ts',before,after}]},
  {edits:[{path:'src/admin/main.tsx',before,after:'const token = sk_live_aaaaaaaaaaaaaaaa'}]},
  {edits:[{path:'src/admin/main.tsx',before,after}],allowProduction:true},
  {edits:[...proposal.edits,...proposal.edits]},
  {edits:[{path:'src/admin/main.tsx',before:'missing source anchor 001',after}]}
 ];
 for(const entry of bad)
  assert.throws(()=>validateOvernightAICandidate({proposal:entry,snapshots,authority}));
});
test('mismatched grant authorization cannot produce candidate edits',()=>{
 for(const edit of [
  x=>x.verified=false,x=>x.productionAllowed=true,x=>x.additionalSpend=1,
  x=>x.manifestDigest='not-a-digest',x=>x.allowedPaths=[]
 ]){
  const a=structuredClone(authority);edit(a);
  assert.throws(()=>validateOvernightAICandidate({proposal,snapshots,authority:a}));
 }
});
test('model response is always validated and never trusted as independent browser evidence',async()=>{
 const m=mock();m.ai.run=async()=>({response:JSON.stringify({edits:proposal.edits,approved:true})});
 const p=createOvernightAIProposal({ai:m.ai,freePlanConfirmed:true,model});
 await assert.rejects(p({objective,snapshots,authority}),/delegated scope/);
});
test('source excerpts cannot carry likely credentials into model prompts',async()=>{
 const m=mock(),p=createOvernightAIProposal({ai:m.ai,freePlanConfirmed:true,model});
 await assert.rejects(p({objective,snapshots:[{...snapshots[0],excerpt:'SUPABASE_SERVICE_ROLE_KEY=secret-value'}],authority}),/request rejected/);
 assert.equal(m.requests.length,0);
});
test('unverified source anchors cannot be modified without independent source snapshot',()=>{
 const s=[{path:'src/admin/main.tsx',excerpt:before+'\n'+before}];
 assert.throws(()=>validateOvernightAICandidate({proposal,snapshots:s,authority}),/unique verified source anchor/);
});
