import test from 'node:test';
import assert from 'node:assert/strict';
import {validateIntake} from './dynamic-intake.mjs';
import {readFileSync} from 'node:fs';
const approved=JSON.parse(readFileSync(new URL('./requests/batch-902-approval.json',import.meta.url),'utf8'));
test('exact independently approved manifest accepted',()=>assert.equal(validateIntake(structuredClone(approved),approved),true));
for(const [name,mutate] of [
 ['unknown batch',m=>m.batchId='999'],
 ['production permission',m=>m.policy.productionAllowed=true],
 ['additional spend',m=>m.policy.additionalSpend=1],
 ['changed objective',m=>m.tasks[0].objective+=' altered'],
 ['changed acceptance',m=>m.tasks[0].acceptance+=' altered'],
 ['invalid dependency',m=>m.tasks[0].dependsOn=[1]],
 ['changed position',m=>m.tasks[0].position=2]
])test('reject '+name,()=>{const m=structuredClone(approved);mutate(m);assert.throws(()=>validateIntake(m,approved));});
test('300 approved positions accepted; 301 rejected',()=>{const m=structuredClone(approved);m.tasks=Array.from({length:300},(_,i)=>({...approved.tasks[0],position:i+1,dependsOn:i?[i]:[]}));assert.equal(validateIntake(structuredClone(m),m),true);m.tasks.push({...m.tasks[299],position:301,dependsOn:[300]});assert.throws(()=>validateIntake(m,m));});
