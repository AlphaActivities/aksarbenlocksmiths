import test from 'node:test';
import assert from 'node:assert/strict';
import {nextBatchAction} from './overnight-batch-policy.mjs';
const tasks=Array.from({length:300},(_,i)=>({position:i+1,status:'queued',dependencies:i?[i]:[]}));
const base={tasks,now:1,deadline:2,remainingAttempts:3,remainingBudget:1,authorized:true};
test('300 sequential assignments resume from durable checkpoint',()=>{
 for(let i=0;i<300;i++){
  const snapshot=tasks.map((t,j)=>({...t,status:j<i?'verified':'queued'}));
  assert.deepEqual(nextBatchAction({...base,tasks:snapshot}),{action:'claim',position:i+1});
 }
 assert.deepEqual(nextBatchAction({...base,tasks:tasks.map(t=>({...t,status:'verified'}))}),{action:'complete'});
});
test('existing execution is reconciled rather than duplicated',()=>{
 assert.equal(nextBatchAction({...base,tasks:[{...tasks[0],status:'running'},...tasks.slice(1)]}).action,'reconcile');
});
test('authorization, deadline and budget fail closed',()=>{
 for(const change of [{authorized:false},{now:2},{remainingAttempts:0},{remainingBudget:0}])
  assert.equal(nextBatchAction({...base,...change}).action,'pause');
});
test('retry and blocked state preserve sequence',()=>{
 for(const [status,action] of [['retryable','retry'],['blocked','pause']])
  assert.equal(nextBatchAction({...base,tasks:[{...tasks[0],status},...tasks.slice(1)]}).action,action);
});
test('invalid dependency rejected',()=>assert.throws(()=>nextBatchAction({...base,tasks:[{...tasks[0],dependencies:[1]}]})));
