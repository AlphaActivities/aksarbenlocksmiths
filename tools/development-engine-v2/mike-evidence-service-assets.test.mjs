import test from 'node:test';
import assert from 'node:assert/strict';
import {makeMikeVersionAssets} from './mike-evidence-service-assets.mjs';
const identity={commit:'a'.repeat(40),version:'v1'};
function fixture(){
 return {readIdentity:async()=>({scope:'private-admin-visual-assets',version:'v1'}),readAsset:async()=>new Response('body',{headers:{'content-type':'text/html','x-alpha-visual-version':'v1'}})};
}
test('reads version-bound HTML',async()=>{
 const assets=await makeMikeVersionAssets(fixture())(identity);
 const asset=await assets.readAsset('/admin/index.html');
 assert.equal(asset.type,'text/html');
 assert.equal(new TextDecoder().decode(asset.body),'body');
});
test('rejects unrelated asset paths',async()=>{
 const assets=await makeMikeVersionAssets(fixture())(identity);
 await assert.rejects(assets.readAsset('/api/crm/session'),/path rejected/);
});
test('rejects mismatched version',async()=>{
 await assert.rejects(makeMikeVersionAssets(fixture())({...identity,version:'v2'}),/version mismatch/);
});
test('rejects response type mismatch',async()=>{
 const assets=await makeMikeVersionAssets(fixture())(identity);
 await assert.rejects(assets.readAsset('/assets/main.css'),/response mismatch/);
});
test('rejects version change during read',async()=>{
 const binding=fixture();
 let count=0;
 binding.readIdentity=async()=>({scope:'private-admin-visual-assets',version:++count<2?'v1':'v2'});
 const assets=await makeMikeVersionAssets(binding)(identity);
 await assert.rejects(assets.readAsset('/admin/index.html'),/version mismatch/);
});

test('three pinned assets use four identity reads rather than seven',async()=>{
 const binding=fixture(); let identities=0, reads=0;
 binding.readIdentity=async()=>{identities++;return {scope:'private-admin-visual-assets',version:'v1'};};
 binding.readAsset=async({path,version})=>{reads++;return new Response('body',{headers:{'content-type':path.endsWith('.css')?'text/css':path.endsWith('.js')?'application/javascript':'text/html','x-alpha-visual-version':version}});};
 const assets=await makeMikeVersionAssets(binding)(identity);
 for(const path of ['/admin/index.html','/assets/main.css','/assets/main.js']) await assets.readAsset(path);
 assert.equal(identities,4); assert.equal(reads,3);
});
test('rejects incorrect asset response version even when identity is correct',async()=>{
 const binding=fixture();
 binding.readAsset=async()=>new Response('body',{headers:{'content-type':'text/html','x-alpha-visual-version':'v2'}});
 const assets=await makeMikeVersionAssets(binding)(identity);
 await assert.rejects(assets.readAsset('/admin/index.html'),/response mismatch/);
});
