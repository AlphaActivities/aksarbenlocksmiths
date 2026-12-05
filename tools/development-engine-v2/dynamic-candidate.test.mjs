import test from 'node:test';
import assert from 'node:assert/strict';
import {executeDynamicCandidate} from './trusted-runtime/dynamic-candidate.mjs';
const base='a'.repeat(40), path='src/admin/Settings.tsx';
const manifest={batchId:'002',client:'mike',policy:{additionalSpend:0,productionAllowed:false,noLiveCustomerDataWrites:true,stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,autonomousExecutionRequired:true},tasks:[{position:1,objective:'Repair',acceptance:'Verified',dependsOn:[],execution:{mode:'approved-edits',base,edits:[{path,before:'old',after:'new'}]}}]};
function fixture(){return {manifest,approved:manifest,position:1,base,files:{[path]:'old','src/admin/admin.css':'css'},ports:{propose:async()=>({base,edits:[{path,before:'old',after:'new'}]}),testCandidate:async({digest})=>({digest,passed:true,base,position:1,sha:'b'.repeat(40),runId:1,widths:[390,820,1440],notificationsPassed:true,evidence:'fixture'})}}}
test('accepted candidate',async()=>assert.equal((await executeDynamicCandidate(fixture())).candidate[path],'new'));
test('wrong base rejected',async()=>{const f=fixture();f.ports.propose=async()=>({base:'c'.repeat(40),edits:[{path,before:'old',after:'new'}]});await assert.rejects(executeDynamicCandidate(f))});
test('outside scope rejected',async()=>{const f=fixture();f.ports.propose=async()=>({base,edits:[{path:'package.json',before:'old',after:'new'}]});await assert.rejects(executeDynamicCandidate(f))});
for(const [key,value] of Object.entries({digest:'wrong',passed:false,position:2,base:'c'.repeat(40),sha:'bad',runId:0,widths:[390],notificationsPassed:false,evidence:''})){
 test('reject invalid receipt '+key,async()=>{const f=fixture(),original=f.ports.testCandidate;f.ports.testCandidate=async(input)=>({...await original(input),[key]:value});await assert.rejects(executeDynamicCandidate(f))});
}
