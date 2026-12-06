import test from 'node:test';
import assert from 'node:assert/strict';
import {runDynamicAssignment} from './dynamic-assignment.mjs';

const manifest={batchId:'913',client:'mike',policy:{
 additionalSpend:0,productionAllowed:false,stagingOnlyAfterTests:true,
 stopOnUnverifiedFailure:true,noLiveCustomerDataWrites:true,autonomousExecutionRequired:true
},tasks:[{position:1,dependsOn:[],objective:'Visual styling trial',acceptance:'Independent browser approval required',execution:{
 mode:'scoped-ai-multi',base:'a'.repeat(40),targets:[
  {path:'src/admin/Entrance.tsx',anchor:'bell-anchor',maxReplacementChars:600},
  {path:'src/admin/admin.css',anchor:'css-anchor',maxReplacementChars:600}
 ]}}]};
const candidate={'src/admin/Entrance.tsx':'bell-anchor improved','src/admin/admin.css':'css-anchor improved'};
const source={'src/admin/Entrance.tsx':'one bell-anchor two','src/admin/admin.css':'one css-anchor two'};
const ports={
 readDevelopment:async()=>({sha:'a'.repeat(40),files:source}),
 propose:async()=>({base:'a'.repeat(40),edits:[
  {path:'src/admin/Entrance.tsx',before:'bell-anchor',after:'bell-anchor improved'},
  {path:'src/admin/admin.css',before:'css-anchor',after:'css-anchor improved'}]})
};
function context({accepted=false,failError=null}={}){
 const calls={finish:[],fail:[],publish:0};
 const queue={
  claimExpected:async()=>({batchId:'913',client:'mike',position:1,lease:'lease-913'}),
  finish:async(...a)=>calls.finish.push(a),
  fail:async(...a)=>{calls.fail.push(a);if(failError)throw failError}
 };
 const step={do:async(_name,_settings,fn)=>fn(),sleep:async()=>{}};
 const transport={
  submit:async e=>({sha:'b'.repeat(40),base:e.base,digest:e.digest,position:e.position}),
  poll:async request=>accepted?{state:'passed',receipt:{...request,runId:12,passed:true,widths:[390,820,1440],notificationsPassed:true,evidence:'verified'}}:{state:'failed'}
 };
 return {calls,queue,step,transport};
}
test('failed browser acceptance closes original lease and never publishes',async()=>{
 const c=context();
 const result=await runDynamicAssignment({manifest,approved:manifest,position:1,queue:c.queue,step:c.step,transport:c.transport,ports:{...ports,publishAccepted:()=>{c.calls.publish++;throw Error('Unexpected publication')}}});
 assert.equal(result.status,'blocked');assert.equal(result.kind,'acceptance_failed');
 assert.equal(c.calls.finish.length,0);assert.equal(c.calls.fail.length,1);assert.equal(c.calls.publish,0);
 assert.equal(c.calls.fail[0][0].lease,'lease-913');
 const e=JSON.parse(c.calls.fail[0][1].evidence);
 assert.equal(e.note,'Private candidate was rejected, no staging or production publication');
 assert.equal(e.batchId,'913');
});
test('database failure to record blocked state is not swallowed',async()=>{
 const c=context({failError:Error('Database unavailable')});
 await assert.rejects(runDynamicAssignment({manifest,approved:manifest,position:1,queue:c.queue,step:c.step,transport:c.transport,ports}),/Database unavailable/);
 assert.equal(c.calls.fail.length,1);
});
