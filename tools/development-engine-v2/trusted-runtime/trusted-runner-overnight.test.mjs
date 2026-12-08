import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readProtectedOvernightStatus} from './overnight-private-status-bridge.mjs';

const row=Object.freeze({batch_id:'0800',revision:'0',enabled:false,
 total_tasks:1,queued_tasks:1,running_tasks:0,verified_tasks:0,
 retryable_tasks:0,blocked_tasks:0,updated_at:'2026-12-08T05:56:28Z'});
const env=Object.freeze({ALPHA_V2_QUEUE:{connectionString:'postgres://synthetic.invalid/never-connected'}});

function fakePorts({owner=true}={}){
 const events=[];
 function postgresFactory(connection,opts){
  events.push('connect');
  assert.equal(connection,env.ALPHA_V2_QUEUE.connectionString);
  assert.equal(opts.prepare,false);
  const query=async(strings,...args)=>{
   events.push('read');
   assert.match(strings.join('?'),/engine_v2\.overnight_status_summary/);
   assert.deepEqual(args,['0800']);
   return [row];
  };
  query.end=async()=>events.push('close');
  return query;
 }
 return {events,postgresFactory,requireOwner:async()=>{
  events.push('owner');
  return owner;
 }};
}

test('unchanged private Worker fetch and scheduler remain closed to overnight execution',()=>{
 const source=readFileSync(new URL('./trusted-runner.mjs',import.meta.url),'utf8');
 assert(source.includes("export { readProtectedOvernightStatus } from './overnight-private-status-bridge.mjs'"));
 assert(source.includes("export { makePrivateOvernight0800Preflight } from './overnight-0800-pilot-preflight.mjs'"));
 assert.match(source,/fetch\(\)\s*\{\s*return new Response\(null,\s*\{ status: 404 \}\)/);
 assert(!source.includes('readProtectedOvernightStatus('));
 assert(!source.includes('ALPHA_V2_OVERNIGHT_EXECUTION_ENABLED'));
});

test('trusted owner reads registered disabled 8018 batch via actual SQL boundary',async()=>{
 const f=fakePorts();
 const status=await readProtectedOvernightStatus({env,...f,batchId:'0800'});
 assert.deepEqual(status,{batchId:'0800',state:'disabled',revision:0,total:1,
  queued:1,running:0,verified:0,retryable:0,blocked:0,
  productionAllowed:false,additionalSpendCents:0});
 assert.deepEqual(f.events,['owner','connect','read','close']);
 assert.equal(JSON.stringify(status).includes('connectionString'),false);
});

test('untrusted caller cannot bypass owner verification or read SQL',async()=>{
 const f=fakePorts({owner:false});
 await assert.rejects(readProtectedOvernightStatus({env,...f,batchId:'0800'}),/Owner authentication required/);
 assert.deepEqual(f.events,['owner']);
});

test('runner rejects all nonpilot batch identifiers before owner or SQL',async()=>{
 const f=fakePorts();
 for(const id of ['002','0801',800,null,'0800;drop'])
  await assert.rejects(readProtectedOvernightStatus({env,...f,batchId:id}),/Unapproved owner status batch/);
 assert.deepEqual(f.events,[]);
});

test('caller cannot use request data as a substitute for a trusted owner verifier',async()=>{
 const f=fakePorts();
 await assert.rejects(readProtectedOvernightStatus({env,postgresFactory:f.postgresFactory,batchId:'0800'}),
  /Trusted owner verifier missing/);
 assert.deepEqual(f.events,[]);
});

