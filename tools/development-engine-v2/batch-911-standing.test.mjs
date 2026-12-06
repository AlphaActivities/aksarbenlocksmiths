import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {verifyStandingBrowserCandidate} from './browser-standing-approval.mjs';
import {pilotCandidateDigest} from './trusted-runtime/pilot-ci-adapter.mjs';
const manifest=JSON.parse(readFileSync(new URL('./requests/batch-911-standing-preview.json',import.meta.url),'utf8'));
const grant={version:1,grantId:'mike-private-preview-v1',repository:'AlphaActivities/aksarbenlocksmiths',client:'mike',allowedPaths:['src/admin/Entrance.tsx','src/admin/admin.css'],allowedModes:['scoped-ai-multi','approved-edits'],maxTasks:2,issuedAt:'2026-12-06T00:00:00.000Z',expiresAt:'2027-12-06T00:00:00.000Z',rules:{additionalSpend:0,productionAllowed:false,stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,noLiveCustomerDataWrites:true,autonomousExecutionRequired:true}};
const entry={grant,signature:'LWeahLbkO3UYyHLmeEhCu8sozVM9KFJ+C4Y59DpzPL6x682Sd9dhLyH7ljDqwZqAVGT7R8HuRfezta6HN/UJDA=='};
const read=async name=>name.endsWith('.signed.json')?entry:{version:1,revokedIds:[]};
const base='96ffd7b688db135e916e13b51918e625183147c6';
test('actual Batch 911 manifest is independently authorized by owner-protected signing',async()=>{
 assert.equal(manifest.batchId,'911');assert.equal(manifest.policy.productionAllowed,false);
 assert.equal(manifest.tasks[0].execution.base,base);
 const files={'src/admin/Entrance.tsx':'synthetic candidate entrance only','src/admin/admin.css':'synthetic candidate CSS only'};
 const candidate={kind:'alpha-v2-dynamic-test',batchId:manifest.batchId,client:manifest.client,position:1,base,files,digest:await pilotCandidateDigest(files),standingManifest:manifest};
 const x=await verifyStandingBrowserCandidate(candidate,{read,now:new Date('2026-12-06T17:00:00.000Z')});
 assert.equal(x.standing,true);assert.equal(x.base,base);
 assert.equal(manifest.tasks[0].execution.targets.length,2);
 assert.equal(manifest.tasks[0].execution.targets[0].anchor,'<Bell size={16} aria-hidden="true" /> {attention} need attention');
});
test('real Batch 911 scope cannot silently be expanded',async()=>{
 const newPlan=structuredClone(manifest);
 newPlan.tasks[0].execution.targets[1].path='src/admin/Settings.tsx';
 const files={'src/admin/Entrance.tsx':'synthetic','src/admin/Settings.tsx':'synthetic'};
 const candidate={kind:'alpha-v2-dynamic-test',batchId:'911',client:'mike',position:1,base,files,digest:await pilotCandidateDigest(files),standingManifest:newPlan};
 await assert.rejects(verifyStandingBrowserCandidate(candidate,{read,now:new Date('2026-12-06T17:00:00.000Z')}));
});
