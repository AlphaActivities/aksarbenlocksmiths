import test from 'node:test';
import assert from 'node:assert/strict';
import {publishStandingStaging} from './trusted-runtime/standing-staging.mjs';
import {pilotCandidateDigest} from './trusted-runtime/pilot-ci-adapter.mjs';
const base='a'.repeat(40),commit='b'.repeat(40),tree='c'.repeat(40),parentTree='d'.repeat(40),evidenceSha='e'.repeat(40);
const plan={mode:'scoped-ai-multi',base,targets:[
 {path:'src/admin/Entrance.tsx',anchor:'<Bell size={16} aria-hidden="true" />',maxReplacementChars:900},
 {path:'src/admin/admin.css',anchor:'.c1-launch-bell svg { flex: none; color: #e4c48d; }',maxReplacementChars:900}
]};
const policy={additionalSpend:0,productionAllowed:false,stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,noLiveCustomerDataWrites:true,autonomousExecutionRequired:true};
const approved={batchId:'911',client:'mike',policy,tasks:[{position:1,execution:plan}]};
const candidate={'src/admin/Entrance.tsx':'candidate entrance','src/admin/admin.css':'candidate css'};
const digest=await pilotCandidateDigest(candidate);
const receipt={position:1,base,sha:evidenceSha,digest,passed:true,runId:456};
function fixture(){
 let head=base,standingCalls=0;
 const writes=[];
 const request=async(path,method,body)=>{
  if(method)writes.push({path,method,body});
  if(path.endsWith('/git/ref/heads/preview/cloudflare'))return {ref:'refs/heads/preview/cloudflare',object:{sha:head}};
  if(path.endsWith('/git/commits/'+base))return {sha:base,tree:{sha:parentTree}};
  if(path.endsWith('/git/trees'))return {sha:tree};
  if(path.endsWith('/git/commits'))return {sha:commit,tree:{sha:tree},parents:[{sha:base}]};
  if(path.endsWith('/git/refs/heads/preview/cloudflare')){head=body.sha;return {};}
  throw Error('Unexpected mock GitHub request '+path);
 };
 const args={request,approved,base,candidate,receipt,
  verifyStanding:async()=>{standingCalls++;return {authorized:true,productionAllowed:false};},
  verifyGuards:async()=>true,
  verifyAcceptance:async()=>({state:'passed',receipt})
 };
 return {args,writes,move:()=>{head='f'.repeat(40);},count:()=>standingCalls};
}
test('private staging publisher updates only preview branch with accepted two-file tree',async()=>{
 const f=fixture(),r=await publishStandingStaging(f.args);
 assert.deepEqual(r,{sha:commit,digest});
 assert.equal(f.count(),2);
 assert.equal(f.writes.length,3);
 assert.deepEqual(f.writes[0].body.tree.map(e=>e.path),['src/admin/Entrance.tsx','src/admin/admin.css']);
 assert.equal(f.writes[2].body.force,false);
 assert.match(f.writes[2].path,/\/preview\/cloudflare$/);
 assert.match(f.writes[1].body.message,/skip netlify/);
});
test('scope rejects production, client and cost changes with zero writes',async()=>{
 for(const p of [{...policy,productionAllowed:true},{...policy,additionalSpend:1},{...policy,noLiveCustomerDataWrites:false}]){
  const f=fixture();await assert.rejects(publishStandingStaging({...f.args,approved:{...approved,policy:p}}));assert.equal(f.writes.length,0);
 }
});
test('no extra or missing files can reach staging',async()=>{
 for(const c of [{...candidate,'src/admin/Settings.tsx':'malicious'},{'src/admin/admin.css':'only css'}]){
  const f=fixture();await assert.rejects(publishStandingStaging({...f.args,candidate:c}));assert.equal(f.writes.length,0);
 }
});
test('digest and acceptance cannot be faked',async()=>{
 for(const override of [{receipt:{...receipt,digest:'f'.repeat(64)}},{verifyAcceptance:async()=>({state:'failed'})}]){
  const f=fixture();await assert.rejects(publishStandingStaging({...f.args,...override}));assert.equal(f.writes.length,0);
 }
});
test('production rules and signed grant checked before creating a commit',async()=>{
 for(const override of [{verifyStanding:async()=>{throw Error('revoked');}},{verifyGuards:async()=>{throw Error('unsafe GitHub ruleset');}}]){
  const f=fixture();await assert.rejects(publishStandingStaging({...f.args,...override}));assert.equal(f.writes.length,0);
 }
});
test('revocation between writing commit and moving staging ref stops promotion',async()=>{
 const f=fixture();let n=0;
 await assert.rejects(publishStandingStaging({...f.args,verifyStanding:async()=>{if(++n===2)throw Error('permission revoked')}}),/revoked/);
 assert.equal(f.writes.length,2);
 assert.ok(f.writes.every(e=>e.path!=='/repos/AlphaActivities/aksarbenlocksmiths/git/refs/heads/preview/cloudflare'));
});
test('moved private staging branch fails before writing',async()=>{const f=fixture();f.move();await assert.rejects(publishStandingStaging(f.args),/Staging base moved/);assert.equal(f.writes.length,0);});
