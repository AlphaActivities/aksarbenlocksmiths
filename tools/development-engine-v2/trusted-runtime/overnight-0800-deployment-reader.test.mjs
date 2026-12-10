import test from 'node:test';
import assert from 'node:assert/strict';
import {makeOvernight0800DeploymentReader} from './overnight-0800-deployment-reader.mjs';

const sha='a'.repeat(40);
const version='11111111-2222-3333-4444-555555555555';
const receipt=()=>({state:'verified',sha,version,runId:48203488900});
const asset=(path,v=version,body='synthetic CSS, no CRM information')=>({
 status:200,headers:new Headers({'x-alpha-visual-version':v,'content-type':
  path.endsWith('.html')?'text/html; charset=utf-8':
  path.endsWith('.css')?'text/css; charset=utf-8':'application/javascript; charset=utf-8'}),
 arrayBuffer:async()=>new TextEncoder().encode(body).buffer
});
const harness=(overrides={})=>{
 const requests=[];
 let currentVersion=version;
 const binding={
  readIdentity:async()=>({scope:'private-admin-visual-assets',version:currentVersion}),
  readAsset:async args=>{requests.push(args);return asset(args.path,args.version)}
 };
 return {binding,requests,setVersion:v=>currentVersion=v,
  reader:makeOvernight0800DeploymentReader({binding,readStagingReceipt:async()=>receipt()}),
  ...overrides};
};

test('a verified immutable staging receipt permits only scoped visual assets',async()=>{
 const x=harness();const read=await x.reader(sha);
 assert(Object.isFrozen(read));
 for(const path of ['/admin/index.html','/assets/admin.css','/assets/admin.js']){
  const result=await read.readAsset(path);
  assert(result.body instanceof Uint8Array);
  assert(result.body.length>0);
  assert.equal(result.type.split(';')[0],path.endsWith('.html')?'text/html':path.endsWith('.css')?'text/css':'application/javascript');
 }
 assert.deepEqual(x.requests.map(v=>v.path),['/admin/index.html','/assets/admin.css','/assets/admin.js']);
 assert(x.requests.every(v=>v.version===version));
 await read.verifyVersion();
});

test('unavailable binding or invalid immutable staging commit fails before asset read',async()=>{
 for(const b of [{},null,{readIdentity:async()=>({})}]){
  assert.throws(()=>makeOvernight0800DeploymentReader({binding:b,readStagingReceipt:async()=>receipt()}),/capability unavailable/);
 }
 const x=harness();await assert.rejects(x.reader('../admin'),/Invalid staging commit/);
 assert.equal(x.requests.length,0);
});

test('unverified or inconsistent staging deployment receipts fail closed',async()=>{
 const failures=[{state:'queued'},{sha:'b'.repeat(40)},{version:'not-a-worker-version'},
  {runId:0},{runId:'48203488900'}];
 for(const change of failures){
  const x=harness();const reader=makeOvernight0800DeploymentReader({binding:x.binding,
   readStagingReceipt:async()=>({...receipt(),...change})});
  await assert.rejects(reader(sha),/deployment receipt unavailable/);
  assert.equal(x.requests.length,0);
 }
});

test('binding identity must match deployment receipt both before and after observation',async()=>{
 const x=harness();x.setVersion('22222222-3333-4444-5555-666666666666');
 await assert.rejects(x.reader(sha),/Active staging Worker differs/);
 assert.equal(x.requests.length,0);
 x.setVersion(version);
 const read=await x.reader(sha);
 x.setVersion('22222222-3333-4444-5555-666666666666');
 await assert.rejects(read.verifyVersion(),/Active staging Worker differs/);
});

test('read scope denies CRM paths, traversals, queries, remote URLs, and excess path length',async()=>{
 const x=harness(),read=await x.reader(sha);
 const blocked=['/api/crm/queue','/api/crm/session','/admin/queue',
  '/assets/../admin.js','/assets/.env','/assets/admin.js?x=1',
  'https://example.test/assets/admin.css','/assets/'+('x'.repeat(121))+'.css',
  '/assets/admin.map','/assets/admin.css/extra','/admin/index.html?debug=1'];
 for(const path of blocked){await assert.rejects(read.readAsset(path),/outside read scope/)}
 assert.equal(x.requests.length,0);
});

test('incorrect or missing response version, media type, HTTP status and payload fail closed',async()=>{
 const x=harness();const originals=x.binding.readAsset;
 const read=await x.reader(sha);
 const failures=[
  async path=>({...asset(path),status:403}),
  async path=>asset(path,'99999999-9999-9999-9999-999999999999'),
  async path=>({...asset(path),headers:new Headers({'x-alpha-visual-version':version,'content-type':'application/json'})}),
  async path=>asset(path,version,''),
  async path=>asset(path,version,'x'.repeat(2000001))
 ];
 for(const mock of failures){
  x.binding.readAsset=({path})=>mock(path);
  await assert.rejects(read.readAsset('/assets/admin.css'),/identity mismatch|size invalid/);
 }
 x.binding.readAsset=originals;
});
