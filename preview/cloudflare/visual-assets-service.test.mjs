import test from 'node:test';
import assert from 'node:assert/strict';
import {buildPrivateVisualAssetMap,makePrivateVisualAssetService} from './visual-assets-service.mjs';
const version='e278d3dc-f7ec-44f3-a6ae-496e04888a4c';
const admin='/admin/index.html';
const js='/assets/admin.js', css='/assets/admin.css';
const entry=['text/plain',btoa('fixture')];
const assets={[admin]:entry,[js]:entry,[css]:entry,'/api/crm':entry,'/assets/unreferenced.js':entry};
const html='<script src="/assets/admin.js"></script><link href="/assets/admin.css">';
test('only explicitly referenced admin assets are exposed',async()=>{
 const map=buildPrivateVisualAssetMap({html,assets});
 assert.deepEqual(Object.keys(map).sort(),[admin,js,css].sort());
 const service=makePrivateVisualAssetService({assets:map,metadata:{id:version}});
 assert.equal(service.readIdentity().version,version);
 const response=service.readAsset({path:css,version});
 assert.equal(response.headers.get('x-alpha-visual-version'),version);
 assert.equal(await response.text(),'fixture');
 for(const path of ['/api/crm','/assets/unreferenced.js','/assets/../admin.js']) assert.throws(()=>service.readAsset({path,version}));
 assert.throws(()=>service.readAsset({path:css,version:'stale'}));
 assert.throws(()=>service.readAsset({path:css,version,extra:true}));
});
test('missing build or invalid metadata fails closed',()=>{
 assert.throws(()=>buildPrivateVisualAssetMap({html:'',assets}));
 assert.throws(()=>buildPrivateVisualAssetMap({html,assets:{[admin]:entry,[js]:entry}}));
 assert.throws(()=>makePrivateVisualAssetService({assets,metadata:{id:'invalid'}}));
});
