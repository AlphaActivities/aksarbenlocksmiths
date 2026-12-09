// Local Chromium rehearsal against a prepared build kept outside this checkout.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {makePrivateVisualAssetService} from '../../preview/cloudflare/visual-assets-service.mjs';
import {makeOvernight0800DeploymentReader} from './trusted-runtime/overnight-0800-deployment-reader.mjs';
import {collectOvernight0800ServiceVisual} from './overnight-0800-service-visual.mjs';

const [, , prepared, executablePath]=process.argv;
if(!prepared)throw Error('Prepared asset directory required');
const load=filename=>import(pathToFileURL(resolve(prepared,filename)).href);
const [{assets},{visualAssetPaths}]=await Promise.all([load('assets.mjs'),load('visual-assets.mjs')]);
const version='11111111-2222-3333-4444-555555555555';
const stagingCommit='b'.repeat(40);
const receipt={state:'verified',sha:stagingCommit,version,runId:124};
const candidate={passed:true,position:1,sha:'c'.repeat(40),digest:'d'.repeat(64),runId:123};
const approved=Object.fromEntries(visualAssetPaths.map(path=>[path,assets[path]]));
const binding=makePrivateVisualAssetService({assets:approved,metadata:{id:version}});
const readDeployment=makeOvernight0800DeploymentReader({binding,readStagingReceipt:async()=>receipt});

assert.throws(()=>binding.readAsset({path:'/api/crm/queue',version}),/outside scope/);
assert.throws(()=>binding.readAsset({path:'/admin/index.html',version:'stale'}),/version mismatch/);
const browser=await chromium.launch({executablePath,args:['--proxy-server=http://127.0.0.1:1','--disable-quic']});
try{
 const proof=await collectOvernight0800ServiceVisual({browser,readDeployment,stagingCommit,candidate});
 assert.deepEqual(proof.widths,[390,820,1440]);
 assert(proof.samples.every(sample=>sample.rows.length===3));
 assert.equal(proof.authentication,'private-worker-binding');
 console.log(JSON.stringify({rehearsal:true,widths:proof.widths,
  observations:proof.samples.map(sample=>sample.rows.map(row=>({kind:row.kind,width:row.width,color:row.color}))),
  evidenceDigest:proof.evidenceDigest}));
}finally{await browser.close()}
