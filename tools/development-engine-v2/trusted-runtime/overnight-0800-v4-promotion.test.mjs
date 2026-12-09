import assert from 'node:assert/strict';
import test from 'node:test';
import {publishVerifiedOvernightV4Staging} from './dynamic-staging.mjs';
import {pilotCandidateDigest} from './pilot-ci-adapter.mjs';

const base='94ec26a7f0536afd42c9a94df73162225de783b5';
const staged='a'.repeat(40);
const path='src/admin/admin.css';
async function fixture(){
 const candidate={[path]:'exact accepted CSS'};
 const grant={verified:true,assignmentId:'8018',batchId:'0800',productionAllowed:false,additionalSpend:0,
  sourceCommit:base,manifestDigest:'78851cb53b64ae7093ffbac11a244028621caea358011f0b9e5f22992485e5b9'};
 const accepted={passed:true,base,position:1,sha:'b'.repeat(40),digest:await pilotCandidateDigest(candidate)};
 const updates=[];
 let head=base;
 const request=async(endpoint,method,body)=>{
  assert(endpoint.startsWith('/repos/AlphaActivities/aksarbenlocksmiths/'));
  if(endpoint.endsWith('/git/ref/heads/preview/cloudflare'))
   return {ref:'refs/heads/preview/cloudflare',object:{sha:head}};
  if(endpoint.endsWith('/git/commits/'+base))
   return {sha:base,tree:{sha:'c'.repeat(40)}};
  if(endpoint.endsWith('/git/trees')){
   assert.equal(method,'POST');
   assert.deepEqual(body.tree,[{path,content:candidate[path],mode:'100644',type:'blob'}]);
   return {sha:'d'.repeat(40)};
  }
  if(endpoint.endsWith('/git/commits')){
   assert.equal(method,'POST');
   assert.deepEqual(body.parents,[base]);
   assert.match(body.message,/^\[skip netlify\]/);
   return {sha:staged,tree:{sha:'d'.repeat(40)},parents:[{sha:base}]};
  }
  assert(endpoint.endsWith('/git/refs/heads/preview/cloudflare'));
  assert.equal(method,'PATCH');
  assert.deepEqual(body,{sha:staged,force:false});
  updates.push(endpoint);head=body.sha;
  return {object:{sha:head}};
 };
 return {grant,candidate,accepted,request,updates,verifyGuards:async()=>{}};
}
test('v4 staging publication updates one exact CSS file and only private staging',async()=>{
 const f=await fixture();
 assert.deepEqual(await publishVerifiedOvernightV4Staging(f),{sha:staged,digest:f.accepted.digest});
 assert.equal(f.updates.length,1);
 await assert.rejects(publishVerifiedOvernightV4Staging(f),/base moved/);
 assert.equal(f.updates.length,1);
});
test('v4 staging rejects mismatched content and failed rule checks before writes',async()=>{
 const f=await fixture();
 const request=()=>assert.fail('GitHub should be untouched');
 await assert.rejects(publishVerifiedOvernightV4Staging({...f,request,candidate:{[path]:'other'}}),
  /Exact v4 staged candidate/);
 await assert.rejects(publishVerifiedOvernightV4Staging({...f,request,
  verifyGuards:async()=>{throw Error('Guard denies')}}),/Guard denies/);
});
