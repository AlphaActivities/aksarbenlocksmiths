import test from 'node:test';
import assert from 'node:assert/strict';
import {publishDynamicStaging,readStagingReceipt,awaitStagingReceipt} from './trusted-runtime/dynamic-staging.mjs';
import {pilotCandidateDigest} from './trusted-runtime/pilot-ci-adapter.mjs';
const base='a'.repeat(40),commit='b'.repeat(40),tree='c'.repeat(40),parentTree='d'.repeat(40),candidate={'src/admin/Settings.tsx':'verified source'};
const approved={batchId:'011',client:'mike',policy:{productionAllowed:false,stagingOnlyAfterTests:true}};
const digest=await pilotCandidateDigest(candidate);
const receipt={position:1,base,sha:'e'.repeat(40),digest,passed:true,runId:123};
function fixture(){let head=base;const writes=[];const request=async(path,method,body)=>{if(method)writes.push({path,method,body});if(path.endsWith('/git/ref/heads/preview/cloudflare'))return {ref:'refs/heads/preview/cloudflare',object:{sha:head}};if(path.endsWith('/git/commits/'+base))return {sha:base,tree:{sha:parentTree}};if(path.endsWith('/git/trees'))return {sha:tree};if(path.endsWith('/git/commits'))return {sha:commit,tree:{sha:tree},parents:[{sha:base}]};if(path.endsWith('/git/refs/heads/preview/cloudflare')){head=body.sha;return {};}throw Error('Unexpected request');};return {writes,request,move:()=>{head='f'.repeat(40);}};}
const args=f=>({request:f.request,approved,base,candidate,receipt,verifyGuards:async()=>true,verifyAcceptance:async()=>({state:'passed',receipt})});
test('only staging ref updated without force',async()=>{const f=fixture();assert.deepEqual(await publishDynamicStaging(args(f)),{sha:commit,digest});assert.equal(f.writes.length,3);assert.equal(f.writes[2].body.force,false);assert.match(f.writes[2].path,/preview\/cloudflare$/);});
test('reject production permission',async()=>{const f=fixture();await assert.rejects(publishDynamicStaging({...args(f),approved:{...approved,policy:{...approved.policy,productionAllowed:true}}}));assert.equal(f.writes.length,0);});
test('reject extra file',async()=>{const f=fixture();await assert.rejects(publishDynamicStaging({...args(f),candidate:{...candidate,'other.ts':'x'}}));assert.equal(f.writes.length,0);});
test('reject digest mismatch',async()=>{const f=fixture();await assert.rejects(publishDynamicStaging({...args(f),receipt:{...receipt,digest:'bad'}}));assert.equal(f.writes.length,0);});
test('reject failed acceptance',async()=>{const f=fixture();await assert.rejects(publishDynamicStaging({...args(f),verifyAcceptance:async()=>({state:'failed'})}));assert.equal(f.writes.length,0);});
test('reject guard failure',async()=>{const f=fixture();await assert.rejects(publishDynamicStaging({...args(f),verifyGuards:async()=>{throw Error('unsafe');}}));assert.equal(f.writes.length,0);});
test('reject moved staging base',async()=>{const f=fixture();f.move();await assert.rejects(publishDynamicStaging(args(f)));assert.equal(f.writes.length,0);});
const status={context:'alpha-v2/mike-private-staging',creator:{login:'github-actions[bot]'},state:'success',description:'aksarben-admin-review 2d7e4225-4367-47f2-a1ec-0c1807d92979 access=required',target_url:'https://github.com/AlphaActivities/aksarbenlocksmiths/actions/runs/123'};
test('pending receipt',async()=>assert.deepEqual(await readStagingReceipt(async()=>[],commit),{state:'pending'}));
test('reject failed receipt',()=>assert.rejects(readStagingReceipt(async()=>[{...status,state:'failure'}],commit)));
test('ignore spoofed receipt',async()=>assert.deepEqual(await readStagingReceipt(async()=>[{...status,creator:{login:'other'}}],commit),{state:'pending'}));
test('verify exact staging receipt',async()=>assert.equal((await readStagingReceipt(async()=>[status],commit)).runId,123));

test('durable polling waits then verifies',async()=>{let n=0,sleeps=0;const step={do:async(_,opts,fn)=>fn(),sleep:async()=>{sleeps++;}};const result=await awaitStagingReceipt({step,commit,prefix:'test',poll:async()=>++n===2?{state:'verified',sha:commit}:{state:'pending'}});assert.equal(result.sha,commit);assert.equal(sleeps,1);});
test('polling rejects wrong commit',()=>assert.rejects(awaitStagingReceipt({step:{do:async(_,opts,fn)=>fn()},commit,prefix:'test',poll:async()=>({state:'verified',sha:base})})));
test('polling stops at deadline',async()=>{let n=0;await assert.rejects(awaitStagingReceipt({step:{do:async(_,opts,fn)=>fn(),sleep:async()=>{}},commit,prefix:'test',poll:async()=>{n++;return {state:'pending'};}}));assert.equal(n,20);});
