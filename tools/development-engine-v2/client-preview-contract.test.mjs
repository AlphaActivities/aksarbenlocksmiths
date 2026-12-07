import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateClientTargets,assertClientCandidateScope,prepareAuthorizedClientCandidate} from './client-preview-contract.mjs';
const catalog=JSON.parse(readFileSync(new URL('./client-targets-v1.json',import.meta.url),'utf8'));
const now=new Date('2026-12-07T04:00:00Z');
const mockGrant=t=>({version:1,grantId:'general-preview-synthetic-'+t.id,repository:t.repository,branch:t.previewBranch,allowedRoots:['src/'],allowedFiles:[],referenceRepositories:[],allowCreate:true,allowModify:true,allowDelete:false,maxFiles:16,maxTotalBytes:200000,issuedAt:'2026-12-06T00:00:00Z',expiresAt:'2027-01-01T00:00:00Z',rules:{additionalSpend:0,productionAllowed:false,stagingOnlyAfterTests:true,noLiveCustomerDataWrites:true,requireAuthenticatedBrowserAcceptance:true}});
test('all four clients have uniquely pinned private targets including Darcy',()=>{
 assert.equal(validateClientTargets(catalog),true);
 assert.deepEqual(catalog.clients.map(c=>c.id),['mike','missy','juan','darcy']);
 assert.equal(new Set(catalog.clients.map(c=>c.repository)).size,4);
});
test('each client is isolated by its own grant repository, branch and pinned base',()=>{
 for(const t of catalog.clients){
  assert.equal(assertClientCandidateScope({targets:catalog,clientId:t.id,grant:mockGrant(t),base:t.verifiedSourceSha,now}),t);
  assert.throws(()=>assertClientCandidateScope({targets:catalog,clientId:t.id,grant:mockGrant(t),base:'f'.repeat(40),now}),/mismatch/);
 }
});
test('Missy grant cannot authorize Mike, Juan or Darcy files',()=>{
 const grant=mockGrant(catalog.clients[1]);
 for(const other of ['mike','juan','darcy'])assert.throws(()=>assertClientCandidateScope({targets:catalog,clientId:other,grant,base:catalog.clients.find(x=>x.id===other).verifiedSourceSha,now}),/mismatch/);
});
test('Mike existing standing signature is not a general multi-client authorization',()=>{
 const entry={grant:{version:1,grantId:'mike-private-preview-v1',repository:'AlphaActivities/aksarbenlocksmiths',client:'mike',allowedPaths:['src/admin/Entrance.tsx','src/admin/admin.css'],allowedModes:['scoped-ai-multi','approved-edits'],maxTasks:2,issuedAt:'2026-12-06T00:00:00.000Z',expiresAt:'2027-12-06T00:00:00.000Z',rules:{additionalSpend:0,productionAllowed:false,stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,noLiveCustomerDataWrites:true,autonomousExecutionRequired:true}},signature:'LWeahLbkO3UYyHLmeEhCu8sozVM9KFJ+C4Y59DpzPL6x682Sd9dhLyH7ljDqwZqAVGT7R8HuRfezta6HN/UJDA=='};
 const publicKey='-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAXVmmPdq2M4jvCSwxrlRSImH8oFbZKh8sgRoO7Fvp8XE=\n-----END PUBLIC KEY-----\n';
 const t=catalog.clients[0];
 assert.throws(()=>prepareAuthorizedClientCandidate({targets:catalog,clientId:'mike',entry,publicKey,revocationLedger:{version:1,revokedIds:[]},repository:t.repository,branch:t.previewBranch,base:t.verifiedSourceSha,sourceSha:t.verifiedSourceSha,baseFiles:{'src/app.tsx':null},changes:[{op:'create',path:'src/app.tsx',content:'export default 1;',beforeDigest:null}],now}),/signature/);
});
test('insecure catalog changes are rejected',()=>{
 const forged=structuredClone(catalog);
 forged.clients[3].repository=forged.clients[2].repository;
 assert.throws(()=>validateClientTargets(forged),/pinned repository/);
 const forged2=structuredClone(catalog);
 forged2.security.shareCredentialsAcrossClients=true;
 assert.throws(()=>validateClientTargets(forged2),/isolation/);
});
