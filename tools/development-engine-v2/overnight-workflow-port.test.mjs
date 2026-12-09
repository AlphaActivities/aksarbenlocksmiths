import test from 'node:test';
import assert from 'node:assert/strict';
import {makeOvernightWorkflowPorts} from './overnight-workflow-port.mjs';
const digest='d'.repeat(64),approvalCommit='c'.repeat(40);
function fixture(){
 const calls=[];
 const workflow={
  get:async id=>{calls.push(['get',id]);const e=new Error('missing');e.code='INSTANCE_NOT_FOUND';throw e},
  create:async input=>{calls.push(['create',input]);return {
   id:input.id,status:async()=>({status:'queued'})
  }}
 };
 const readInstanceReceipt=async({instanceId})=>{
  calls.push(['receipt',instanceId]);
  return {verified:true,instanceId,manifestDigest:digest};
 };
 const input={batchId:'0800',instanceId:'alpha-v2-activation-0800-v1',
  manifestDigest:digest,taskCount:300,approvalCommit,productionAllowed:false,additionalSpend:0};
 return {calls,workflow,readInstanceReceipt,input};
}
test('disabled transport never calls Cloudflare or the receipt reader',async()=>{
 const f=fixture(),p=makeOvernightWorkflowPorts({workflow:f.workflow,readInstanceReceipt:f.readInstanceReceipt});
 await assert.rejects(p.findInstance({instanceId:f.input.instanceId}),/disabled/);
 await assert.rejects(p.createInstance(f.input),/disabled/);
 assert.deepEqual(f.calls,[]);
});
test('validated immutable workflow identity with real status() API and zero spend payload',async()=>{
 const f=fixture(),p=makeOvernightWorkflowPorts({workflow:f.workflow,readInstanceReceipt:f.readInstanceReceipt,enabled:true});
 assert.equal(await p.findInstance({instanceId:f.input.instanceId}),null);
 assert.deepEqual(await p.createInstance(f.input),{
  instanceId:f.input.instanceId,manifestDigest:digest,status:'queued'
 });
 assert.equal(f.calls.length,2);
 assert.deepEqual(f.calls[1][1].params,{batchId:'0800',manifestDigest:digest,
  taskCount:300,approvalCommit,productionAllowed:false,additionalSpend:0});
});
test('existing instance needs a separate verified matching digest receipt',async()=>{
 const f=fixture();
 f.workflow.get=async id=>({id,status:async()=>({status:'running'})});
 const p=makeOvernightWorkflowPorts({workflow:f.workflow,readInstanceReceipt:f.readInstanceReceipt,enabled:true});
 assert.deepEqual(await p.findInstance({instanceId:f.input.instanceId}),{
  instanceId:f.input.instanceId,manifestDigest:digest
 });
 assert.deepEqual(f.calls,[['receipt',f.input.instanceId]]);
});
test('missing signed database proof fails even when Cloudflare returns an instance',async()=>{
 const f=fixture();
 f.workflow.get=async id=>({id,status:async()=>({status:'running'})});
 f.readInstanceReceipt=async()=>({verified:false,instanceId:f.input.instanceId,manifestDigest:digest});
 const p=makeOvernightWorkflowPorts({workflow:f.workflow,readInstanceReceipt:f.readInstanceReceipt,enabled:true});
 await assert.rejects(p.findInstance({instanceId:f.input.instanceId}),/receipt missing/);
});
test('unknown Cloudflare errors are never disguised as not found',async()=>{
 const f=fixture();f.workflow.get=async()=>{throw new Error('403 access denied')};
 const p=makeOvernightWorkflowPorts({workflow:f.workflow,readInstanceReceipt:f.readInstanceReceipt,enabled:true});
 await assert.rejects(p.findInstance({instanceId:f.input.instanceId}),/403/);
});
test('existing instance requires the actual WorkflowInstance status method',async()=>{
 const f=fixture();f.workflow.get=async()=>({id:f.input.instanceId,status:'running',manifestDigest:digest});
 const p=makeOvernightWorkflowPorts({workflow:f.workflow,readInstanceReceipt:f.readInstanceReceipt,enabled:true});
 await assert.rejects(p.findInstance({instanceId:f.input.instanceId}),/identity mismatch/);
});
test('legacy Batch 002, spending and production escalation fail closed',async()=>{
 const bad=[
  {batchId:'002',instanceId:'alpha-v2-activation-002-v1'},
  {additionalSpend:1},{productionAllowed:true},{taskCount:1001},
  {approvalCommit:'not-a-commit'},{instanceId:'alpha-v2-activation-0801-v1'}
 ];
 const f=fixture(),p=makeOvernightWorkflowPorts({workflow:f.workflow,readInstanceReceipt:f.readInstanceReceipt,enabled:true});
 for(const change of bad)await assert.rejects(p.createInstance({...f.input,...change}),/Unauthorized/);
 assert.deepEqual(f.calls,[]);
});
test('creation must return the expected instance id and actual queued status()',async()=>{
 const f=fixture();f.workflow.create=async input=>({
  id:input.id,status:async()=>({status:'errored'})
 });
 const p=makeOvernightWorkflowPorts({workflow:f.workflow,readInstanceReceipt:f.readInstanceReceipt,enabled:true});
 await assert.rejects(p.createInstance(f.input),/status mismatch/);
});
test('missing durable instance proof port is not a valid protected binding',()=>{
 const f=fixture();
 assert.throws(()=>makeOvernightWorkflowPorts({workflow:f.workflow}),/bindings unavailable/);
});
