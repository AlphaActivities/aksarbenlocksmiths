import test from 'node:test';
import assert from 'node:assert/strict';
import {makeStandingRegistrationPorts} from './standing-registration-postgres.mjs';
const env={ALPHA_V2_QUEUE:{connectionString:'postgres://fake.invalid/dev'}};
const manifest={
 batchId:'002',client:'mike',
 policy:{additionalSpend:0,productionAllowed:false,noLiveCustomerDataWrites:true,
  stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,autonomousExecutionRequired:true},
 tasks:[{position:1,assignmentId:'011',objective:'Improve private UI',
  acceptance:'Verify accessible navigation and mobile screen',
  dependsOn:[],execution:{mode:'scoped-ai-multi',base:'a'.repeat(40),
   targets:[{path:'src/admin/main.tsx',anchor:'const matchingMenuControl = true;',maxReplacementChars:200}]}}]
};
const signerCommit='b'.repeat(40);
function fixture({accept=true,missing=false}={}){
 const statements=[],connections=[];
 const postgresFactory=(conn,options)=>{
  assert.equal(conn,env.ALPHA_V2_QUEUE.connectionString);
  assert.equal(options.prepare,false);
  const sql=async(strings,...params)=>{
   const statement=strings.join('?');
   statements.push({statement,params});
   if(statement.includes('standing_visual_register'))
    return [{accepted:accept}];
   if(statement.includes('from engine_v2.dynamic_batches'))
    return missing?[]:[{batch_id:'002',manifest,approval_commit:signerCommit}];
   if(statement.includes('from engine_v2.dynamic_tasks'))
    return [{task_position:1,dependencies:[],status:'queued'}];
   throw Error('Unrecognized SQL operation');
  };
  sql.end=async()=>{connections.push('closed')};
  return sql;
 };
 return {statements,connections,postgresFactory};
}
test('signed registration port calls only the narrow installed database routine',async()=>{
 const x=fixture();
 const ports=makeStandingRegistrationPorts({env,postgresFactory:x.postgresFactory,enabled:true});
 assert.equal(await ports.registerManifest({batchId:'002',manifest,signerCommit}),true);
 assert.equal(x.statements.length,1);
 assert(x.statements[0].statement.includes('engine_v2.standing_visual_register'));
 assert.deepEqual(x.statements[0].params,[ '002', JSON.stringify(manifest),signerCommit ]);
 assert.equal(x.connections.length,1);
});
test('private durable readback returns the exact manifest, approval and task statuses',async()=>{
 const x=fixture();
 const ports=makeStandingRegistrationPorts({env,postgresFactory:x.postgresFactory,enabled:true});
 const saved=await ports.readRegistered('002');
 assert.equal(saved.batchId,'002');
 assert.equal(saved.approvalCommit,signerCommit);
 assert.deepEqual(saved.manifest,manifest);
 assert.deepEqual(saved.tasks,[{position:1,dependencies:[],status:'queued'}]);
 assert.equal(x.connections.length,1);
});
test('disabled write is never sent to the database',async()=>{
 const x=fixture();
 const ports=makeStandingRegistrationPorts({env,postgresFactory:x.postgresFactory});
 await assert.rejects(ports.registerManifest({batchId:'002',manifest,signerCommit}),/disabled/);
 assert.equal(x.statements.length,0);
});
test('rejected database insert does not claim success',async()=>{
 const x=fixture({accept:false});
 const ports=makeStandingRegistrationPorts({env,postgresFactory:x.postgresFactory,enabled:true});
 await assert.rejects(ports.registerManifest({batchId:'002',manifest,signerCommit}),/refused/);
 assert.equal(x.connections.length,1);
});
test('missing durable readback is an error rather than an empty successful batch',async()=>{
 const x=fixture({missing:true});
 const ports=makeStandingRegistrationPorts({env,postgresFactory:x.postgresFactory,enabled:true});
 await assert.rejects(ports.readRegistered('002'),/receipt missing/);
 assert.equal(x.connections.length,1);
});
test('unrelated backend files and production grants cannot reach the database',async()=>{
 for(const change of [
  m=>m.tasks[0].execution.targets[0].path='netlify/functions/crm.mjs',
  m=>m.policy.productionAllowed=true,
  m=>m.policy.additionalSpend=3,
  m=>m.batchId='003'
 ]){
  const x=fixture(),ports=makeStandingRegistrationPorts({env,postgresFactory:x.postgresFactory,enabled:true});
  const illegal=structuredClone(manifest);change(illegal);
  await assert.rejects(ports.registerManifest({batchId:'002',manifest:illegal,signerCommit}),/outside scope/);
  assert.equal(x.statements.length,0);
 }
});
