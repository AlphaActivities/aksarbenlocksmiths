import test from 'node:test';
import assert from 'node:assert/strict';
import {patchOvernightUiAssets} from './overnight-ui-patch.mjs';

const sample=Object.freeze({
 '/auth.mjs':"if(!['alpha_v2_command_center_register_push'].includes(name))throw Error('Unsupported private action.');",
 '/index.html':'<section id="lab"><div id="lab-metrics" class="metrics" aria-label="Engineering verification counts"></div></section>',
 '/app.mjs':`import {updateOwnerDraft,getOwnerBatchDetails} from './auth.mjs';
function clearProtectedView(){
 $('lab-diagnostics').textContent='';
}
let authEpoch=0;
async function refresh(animate=false){
  setOwnerView(true);
  if((animate||initialReveal) && true)animateVisiblePanel();
}
`
});
test('private owner UI patch is additive, requires exact existing anchors and no network',()=>{
 const o=patchOvernightUiAssets(sample);
 assert.notEqual(o,sample);
 assert.equal(sample['/auth.mjs'].includes('alpha_v2_overnight_owner_status'),false);
 assert.equal(sample['/index.html'].includes('overnight-owner-status'),false);
 assert(o['/auth.mjs'].includes("'alpha_v2_overnight_owner_status'].includes(name)"));
 assert(o['/index.html'].includes('id="overnight-owner-status"'));
 assert(o['/app.mjs'].includes("ownerAuthorizedRpc('alpha_v2_overnight_owner_status')"));
 assert(o['/app.mjs'].includes("status.state==='disabled'"));
 assert(o['/app.mjs'].includes("value.productionAllowed!==false"));
 assert(o['/app.mjs'].includes("box.replaceChildren(title,detail)"));
 assert(o['/app.mjs'].includes("box.textContent='Overnight status temporarily unavailable.'"));
 assert(o['/app.mjs'].includes("void loadOvernightOwnerStatus()"));
 assert(o['/app.mjs'].includes("overnight.hidden=true;overnight.textContent=''"));
 assert(!o['/app.mjs'].includes("ALPHA_V2_OVERNIGHT_EXECUTION_ENABLED"));
});
test('changed owner auth source and duplicate patch anchors fail closed',()=>{
 assert.throws(()=>patchOvernightUiAssets({...sample,'/auth.mjs':'changed'}),
  /Command Center source changed/);
 assert.throws(()=>patchOvernightUiAssets({...sample,'/app.mjs':sample['/app.mjs']+sample['/app.mjs']}),
  /Command Center source changed/);
 assert.throws(()=>patchOvernightUiAssets({...sample,'/index.html':'<div></div>'}),
  /Command Center source changed/);
});
test('no extra owner password or secret credential fields are added',()=>{
 const o=patchOvernightUiAssets(sample),added=Object.keys(o).map(p=>o[p]).join('\n');
 assert(!added.includes('CLOUDFLARE_API_TOKEN'));
 assert(!added.includes('GITHUB_APP_PRIVATE_KEY'));
 assert(!added.includes('service_role'));
 assert(!added.includes('SIG_N'));
});
