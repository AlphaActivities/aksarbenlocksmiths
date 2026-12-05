import test from 'node:test';
import assert from 'node:assert/strict';
import {validateIntake} from './dynamic-intake.mjs';
import {readFileSync} from 'node:fs';
const make=(n=10)=>({batchId:'002',client:'mike',policy:{additionalSpend:0,productionAllowed:false,noLiveCustomerDataWrites:true,stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,autonomousExecutionRequired:true},tasks:Array.from({length:n},(_,i)=>({position:i+1,objective:'Objective '+i,acceptance:'Evidence '+i,dependsOn:i?[i]:[]}))});
for(const n of [1,10,22,44,45,100,300]) test('accept approved '+n,()=>{const a=make(n);assert.equal(validateIntake(structuredClone(a),a),true)});
for(const n of [0,301]) test('reject size '+n,()=>{const a=make(n);assert.throws(()=>validateIntake(a,a))});
for(const [name,change] of Object.entries({client:x=>x.client='juan',batch:x=>x.batchId='003',production:x=>x.policy.productionAllowed=true,spend:x=>x.policy.additionalSpend=1,data:x=>x.policy.noLiveCustomerDataWrites=false,objective:x=>x.tasks[0].objective='changed',acceptance:x=>x.tasks[0].acceptance='changed',dependency:x=>x.tasks[0].dependsOn=[1],autonomy:x=>x.policy.autonomousExecutionRequired=false})) test('reject '+name,()=>{const a=make(),x=structuredClone(a);change(x);assert.throws(()=>validateIntake(x,a))});


test('registered exact approval accepts reordered nested execution keys but rejects altered values',()=>{
 const expected=JSON.parse(readFileSync(new URL('./requests/batch-906-approval.json',import.meta.url)));
 const accepted=structuredClone(expected);
 accepted.tasks[0].execution={edits:accepted.tasks[0].execution.edits.map(e=>({after:e.after,path:e.path,before:e.before})),base:accepted.tasks[0].execution.base,mode:'approved-edits'};
 assert.equal(validateIntake(accepted,expected),true);
 const changed=structuredClone(accepted);
 changed.tasks[0].execution.edits[0].after+=' unapproved';
 assert.throws(()=>validateIntake(changed,expected),/Unapproved task/);
});
