import test from 'node:test';
import assert from 'node:assert/strict';
import {planSequentialWaves,reconcileWaves,nextRunnableWave,validateWaveAgainstGrant} from './batch-wave-planner.mjs';
const grant={maxTasks:2,rules:{additionalSpend:0,productionAllowed:false,stagingOnlyAfterTests:true}};
test('900 improvements form 450 strictly sequential, two-position bounded batches',()=>{
 const waves=planSequentialWaves({improvements:900,firstBatchId:1200});
 assert.equal(waves.length,450);
 assert.deepEqual(waves[0],{batchId:'1200',firstImprovement:1,lastImprovement:2,count:2,dependsOnBatch:null});
 assert.deepEqual(waves.at(-1),{batchId:'1649',firstImprovement:899,lastImprovement:900,count:2,dependsOnBatch:'1648'});
 assert.equal(validateWaveAgainstGrant(waves,grant),true);
});
test('1201 improvements cross 900 boundary without ID collision and preserve 1-based positions',()=>{
 const waves=planSequentialWaves({improvements:1201,firstBatchId:5000});
 assert.equal(waves.length,601);
 assert.equal(waves.at(-1).count,1);
 assert.equal(waves.at(-1).firstImprovement,1201);
 assert.equal(new Set(waves.map(x=>x.batchId)).size,601);
 assert.equal(reconcileWaves(waves).queued,1201);
 assert.equal(reconcileWaves(waves).percent,0);
});
test('database permits 300 positions per batch but signed Mike grant must still restrict to 2',()=>{
 const waves=planSequentialWaves({improvements:1200,maxTasksPerBatch:300});
 assert.equal(waves.length,4);
 assert.throws(()=>validateWaveAgainstGrant(waves,grant),/grant/);
 assert.equal(validateWaveAgainstGrant(waves,{...grant,maxTasks:300}),true);
 assert.throws(()=>planSequentialWaves({improvements:1,maxTasksPerBatch:301}),/Database/);
});
test('verified receipts count success, blocked is not counted and stops all subsequent waves',()=>{
 const waves=planSequentialWaves({improvements:6,firstBatchId:9000});
 const receipts=new Map([['9000',['verified','verified']],['9001',['blocked','queued']]]);
 const r=reconcileWaves(waves,receipts);
 assert.deepEqual({verified:r.verified,blocked:r.blocked,queued:r.queued,percent:r.percent,completed:r.completedWaves},{verified:2,blocked:1,queued:3,percent:33,completed:1});
 assert.equal(nextRunnableWave(waves,receipts),null);
 receipts.set('9001',['verified','verified']);
 assert.equal(nextRunnableWave(waves,receipts)?.batchId,'9002');
});
test('no replay into a running batch or a partially registered batch',()=>{
 const waves=planSequentialWaves({improvements:4});
 assert.equal(nextRunnableWave(waves)?.batchId,'1000');
 assert.equal(nextRunnableWave(waves,new Map([['1000',['verified','running']]])),null);
 assert.equal(nextRunnableWave(waves,new Map([['1000',['verified','queued']]])),null);
 assert.throws(()=>reconcileWaves(waves,new Map([['1000',['verified']]])),/completeness/);
});
test('ID exhaustion and invalid protective grant rules are blocked',()=>{
 assert.throws(()=>planSequentialWaves({improvements:4,firstBatchId:999999999999}),/exhausted/);
 assert.throws(()=>planSequentialWaves({improvements:0}),/Unreasonable/);
 assert.throws(()=>planSequentialWaves({improvements:10001}),/Unreasonable/);
 assert.throws(()=>validateWaveAgainstGrant(planSequentialWaves({improvements:2}),{...grant,rules:{...grant.rules,productionAllowed:true}}),/protective/);
});
