import test from 'node:test';
import assert from 'node:assert/strict';
import {makeOvernightWorkflowPorts} from './overnight-workflow-port.mjs';
const digest='d'.repeat(64),approvalCommit='c'.repeat(40);
function fixture(){
 const calls=[];
 const workflow={
  get:async id=>{calls.push(['get',id]);const e=new Error('missing');e.code='INSTANCE_NOT_FOUND';throw e},
  create:async input=>{calls.push(['create',input]);return {id:input.id,manifestDigest:input.params.manifestDigest,status:'queued'}}
 };
 const input={batchId:'0800',instanceId:'alpha-v2-activation-0800-v1',
  manifestDigest:digest,taskCount:300,approvalCommit,productionAllowed:false,additionalSpend:0};
 return {calls,workflow,input};
}
test('disabled transport never makes any Cloudflare API calls',async()=>{
 const f=fixture(),p=makeOvernightWorkflowPorts({workflow:f.workflow});
 await assert.rejects(p.findInstance({instanceId:f.input.instanceId}),/disabled/);
 await assert.rejects(p.createInstance(f.input),/disabled/);
 assert.deepEqual(f.calls,[]);
});
test('validated immutable workflow identity and safe zero spend payload',async()=>{
 const f=fixture(),p=makeOvernightWorkflowPorts({workflow:f.workflow,enabled:true});
 assert.equal(await p.findInstance({instanceId:f.input.instanceId}),null);
 assert.deepEqual(await p.createInstance(f.input),{
  instanceId:f.input.instanceId,manifestDigest:digest,status:'queued'
 });
 assert.equal(f.calls.length,2);
 assert.deepEqual(f.calls[1][1].params,{batchId:'0800',manifestDigest:digest,
  taskCount:300,approvalCommit,productionAllowed:false,additionalSpend:0});
});
test('unknown Cloudflare errors are never disguised as not found',async()=>{
 const f=fixture();f.workflow.get=async()=>{throw new Error('403 access denied')};
 const p=makeOvernightWorkflowPorts({workflow:f.workflow,enabled:true});
 await assert.rejects(p.findInstance({instanceId:f.input.instanceId}),/403/);
});
test('existing workflow digest mismatch is never trusted',async()=>{
 const f=fixture();f.workflow.get=async()=>({id:f.input.instanceId,manifestDigest:'oops'});
 const p=makeOvernightWorkflowPorts({workflow:f.workflow,enabled:true});
 await assert.rejects(p.findInstance({instanceId:f.input.instanceId}),/identity mismatch/);
});
test('legacy Batch 002, spending and production escalation all fail closed',async()=>{
 const bad=[
  {batchId:'002',instanceId:'alpha-v2-activation-002-v1'},
  {additionalSpend:1},{productionAllowed:true},{taskCount:301},
  {approvalCommit:'not-a-commit'},{instanceId:'alpha-v2-activation-0801-v1'}
 ];
 const f=fixture(),p=makeOvernightWorkflowPorts({workflow:f.workflow,enabled:true});
 for(const change of bad)await assert.rejects(p.createInstance({...f.input,...change}),/Unauthorized/);
 assert.deepEqual(f.calls,[]);
});
test('workflow creation must return a matching durable receipt',async()=>{
 const f=fixture();f.workflow.create=async input=>({id:input.id,manifestDigest:'f'.repeat(64),status:'queued'});
 const p=makeOvernightWorkflowPorts({workflow:f.workflow,enabled:true});
 await assert.rejects(p.createInstance(f.input),/evidence mismatch/);
});
