import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parseGeneralAIResponse,proposeFromVerifiedGeneralGrant,proposeSignedGeneralPreview} from './general-preview-proposal.mjs';
const targets=JSON.parse(readFileSync(new URL('./client-targets-v1.json',import.meta.url),'utf8'));
const catalog=JSON.parse(readFileSync(new URL('./reference-architecture-v1.json',import.meta.url),'utf8'));
const t=targets.clients.find(x=>x.id==='missy');
const now=new Date('2026-12-07T05:00:00Z');
const base=t.verifiedSourceSha;
const grant={version:1,grantId:'general-preview-synthetic-missy',repository:t.repository,branch:t.previewBranch,allowedRoots:['src/'],allowedFiles:[],referenceRepositories:['AlphaActivities/Rodents-Extermination'],allowCreate:true,allowModify:true,allowDelete:false,maxFiles:4,maxTotalBytes:12000,issuedAt:'2026-12-06T00:00:00Z',expiresAt:'2027-01-01T00:00:00Z',rules:{additionalSpend:0,productionAllowed:false,stagingOnlyAfterTests:true,noLiveCustomerDataWrites:true,requireAuthenticatedBrowserAcceptance:true}};
const old='export default function App(){return <div>Old demo</div>}\n';
const changes=[{op:'modify',path:'src/App.tsx',content:'export default function App(){return <main>New demo</main>}\n',beforeDigest:createHash('sha256').update(old).digest('hex')},{op:'create',path:'src/components/PreviewPage.tsx',content:'export default function PreviewPage(){return <section>Synthetic preview</section>}\n',beforeDigest:null}];
const input={freePlanConfirmed:true,grant,targets,catalog,clientId:'missy',repository:t.repository,branch:t.previewBranch,base,sourceSha:base,baseFiles:{'src/App.tsx':old,'src/components/PreviewPage.tsx':null},objective:'Create a synthetic dashboard component and update the application entry point',acceptance:'Independent tests must verify responsive rendering without live customer data',referenceRepositories:['AlphaActivities/Rodents-Extermination'],now};
test('strict JSON response allows only explicit create/modify candidate data',()=>{
 assert.deepEqual(parseGeneralAIResponse({response:JSON.stringify({changes})}),changes);
 assert.throws(()=>parseGeneralAIResponse({response:'{"changes":[],"production":true}'}),/explicit changes/);
 assert.throws(()=>parseGeneralAIResponse({response:'not-json'}));
});
test('bounded AI produces two-file candidate, computes digests and cannot publish itself',async()=>{
 const ai={run:async()=>({response:JSON.stringify({changes})})};
 const result=await proposeFromVerifiedGeneralGrant({...input,ai});
 assert.deepEqual(result.candidate.created,['src/components/PreviewPage.tsx']);
 assert.deepEqual(result.candidate.modified,['src/App.tsx']);
 assert.equal(result.attempts,1);
 assert.equal(result.mayPublish,false);
 assert.equal(result.requiresIndependentAcceptance,true);
 assert.match(result.candidate.digest,/^[a-f0-9]{64}$/);
});
test('invalid AI changes can be corrected in next bounded attempt without bypassing scope',async()=>{
 let calls=0;
 const ai={run:async()=>({response:JSON.stringify({changes:++calls===1?[{...changes[1],path:'src/private/credentials.json'}]:changes})})};
 const result=await proposeFromVerifiedGeneralGrant({...input,ai});
 assert.equal(calls,2);
 assert.equal(result.attempts,2);
});
test('unauthorized cross-client or stale source is rejected before model usage',async()=>{
 let called=false;const ai={run:async()=>{called=true;return {response:JSON.stringify({changes})}}};
 await assert.rejects(()=>proposeFromVerifiedGeneralGrant({...input,ai,clientId:'darcy'}),/mismatch/);
 await assert.rejects(()=>proposeFromVerifiedGeneralGrant({...input,ai,sourceSha:'a'.repeat(40)}),/checkout/);
 assert.equal(called,true); // stale source is rejected after inference, but before any publish
});
test('missing free AI confirmation and unbounded acceptance are rejected',async()=>{
 const ai={run:async()=>({response:JSON.stringify({changes})})};
 await assert.rejects(()=>proposeFromVerifiedGeneralGrant({...input,ai,freePlanConfirmed:false}),/free AI/);
 await assert.rejects(()=>proposeFromVerifiedGeneralGrant({...input,ai,objective:'short'}),/Bounded/);
});
test('the old Mike signer grant cannot authorize new client file generation',async()=>{
 const entry={grant:{version:1,grantId:'mike-private-preview-v1',repository:'AlphaActivities/aksarbenlocksmiths',client:'mike',allowedPaths:['src/admin/Entrance.tsx','src/admin/admin.css'],allowedModes:['scoped-ai-multi','approved-edits'],maxTasks:2,issuedAt:'2026-12-06T00:00:00.000Z',expiresAt:'2027-12-06T00:00:00.000Z',rules:{additionalSpend:0,productionAllowed:false,stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,noLiveCustomerDataWrites:true,autonomousExecutionRequired:true}},signature:'LWeahLbkO3UYyHLmeEhCu8sozVM9KFJ+C4Y59DpzPL6x682Sd9dhLyH7ljDqwZqAVGT7R8HuRfezta6HN/UJDA=='};
 const publicKey='-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAXVmmPdq2M4jvCSwxrlRSImH8oFbZKh8sgRoO7Fvp8XE=\n-----END PUBLIC KEY-----\n';
 await assert.rejects(()=>proposeSignedGeneralPreview({...input,ai:{run:async()=>{throw Error('Never run')}},entry,publicKey,revocationLedger:{version:1,revokedIds:[]}}),/signature/);
});
