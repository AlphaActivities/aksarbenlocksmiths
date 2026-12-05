import test from 'node:test';
import assert from 'node:assert/strict';
import {executeDynamicCandidate} from './trusted-runtime/dynamic-candidate.mjs';
const base='6a0fd394602146f3de79e955143d5b39c0c14a5b';
const settings='src/admin/Settings.tsx', css='src/admin/admin.css';
const approved={batchId:'011',client:'mike',policy:{additionalSpend:0,productionAllowed:false,noLiveCustomerDataWrites:true,stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,autonomousExecutionRequired:true},tasks:[{position:1,objective:'Repair notification recovery',acceptance:'Recovery verified',dependsOn:[]}]};
for(const [name,source,path] of [['wrong source','a'.repeat(40),settings],['wrong file',base,css],['allowed candidate',base,settings]]){
 test(name,async()=>{
 let called=false;
 const run=executeDynamicCandidate({manifest:approved,approved,position:1,base:source,files:{[settings]:'before',[css]:'before'},ports:{propose:async()=>({base:source,edits:[{path,before:'before',after:'after'}]}),testCandidate:async({digest})=>{called=true;return {passed:true,digest,base:source,position:1,sha:'b'.repeat(40),runId:1,widths:[390,820,1440],notificationsPassed:true,evidence:'fixture'};}}});
 if(name==='allowed candidate'){assert.equal((await run).status,'candidate-verified');assert.equal(called,true);}
 else {await assert.rejects(run,/Assignment 011/);assert.equal(called,false);}
 });
}
