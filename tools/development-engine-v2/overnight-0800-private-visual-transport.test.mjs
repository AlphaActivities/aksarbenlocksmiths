import assert from 'node:assert/strict';
import {test} from 'node:test';
import {buildPrivateVisualAssetMap,makePrivateVisualAssetService} from '../../preview/cloudflare/visual-assets-service.mjs';
import {makeOvernight0800DeploymentReader} from './trusted-runtime/overnight-0800-deployment-reader.mjs';

const version='11111111-2222-3333-4444-555555555555';
const commit='a'.repeat(40);
const html='<script src="/assets/admin-a.js"></script><link href="/assets/admin-b.css" rel="stylesheet">';
const asset=(type,body)=>[type,Buffer.from(body).toString('base64')];
const assets={'/admin/index.html':asset('text/html',html),
 '/assets/admin-a.js':asset('application/javascript','sample.js'),
 '/assets/admin-b.css':asset('text/css','sample.css'),
 '/assets/unrelated.js':asset('application/javascript','unrelated'),
 '/api/crm/session':asset('application/json','private')};
const scoped=buildPrivateVisualAssetMap({html,assets});
const receipt={sha:commit,state:'verified',version,runId:13};

test('staging binding exposes only the admin entry and the generated files it references',async()=>{
 assert.deepEqual(Object.keys(scoped),['/admin/index.html','/assets/admin-a.js','/assets/admin-b.css']);
 const binding=makePrivateVisualAssetService({assets:scoped,metadata:{id:version}});
 assert.deepEqual(binding.readIdentity(),{version,scope:'private-admin-visual-assets'});
 for(const path of ['/api/crm/session','/admin/sw.js','/assets/unrelated.js','/assets/admin-b.css?secret=x'])
  assert.throws(()=>binding.readAsset({path,version}),/outside scope/);
 assert.throws(()=>binding.readAsset({path:'/admin/index.html',version,method:'POST'}),/version mismatch/);
 assert.throws(()=>binding.readAsset({path:'/admin/index.html',version:'wrong'}),/version mismatch/);
 assert.equal(await binding.readAsset({path:'/admin/index.html',version}).text(),html);
});
test('deployment reader rejects stale receipt, missing authorization and version changes',async()=>{
 const binding=makePrivateVisualAssetService({assets:scoped,metadata:{id:version}});
 const withReceipt=(b,s)=>makeOvernight0800DeploymentReader({binding:b,readStagingReceipt:async()=>s});
 const reader=withReceipt(binding,receipt);
 const deployed=await reader(commit);
 assert.equal(new TextDecoder().decode((await deployed.readAsset('/assets/admin-b.css')).body),'sample.css');
 await assert.rejects(deployed.readAsset('/api/crm/session'),/outside read scope/);
 await assert.rejects(withReceipt(binding,{...receipt,state:'pending'})(commit),/receipt unavailable/);
 const stale={...binding,readIdentity:()=>({version:'old',scope:'private-admin-visual-assets'})};
 await assert.rejects(withReceipt(stale,receipt)(commit),/differs/);
 const switched={...binding,readAsset:()=>new Response('sample',{headers:{'content-type':'text/css'}})};
 await assert.rejects((await withReceipt(switched,receipt)(commit)).readAsset('/assets/admin-b.css'),/identity mismatch/);
});
