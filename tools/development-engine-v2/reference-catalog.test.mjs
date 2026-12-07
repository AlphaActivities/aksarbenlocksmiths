import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateReferenceCatalog,selectReferenceArchitecture} from './reference-catalog.mjs';
const catalog=JSON.parse(readFileSync(new URL('./reference-architecture-v1.json',import.meta.url),'utf8'));
const now=new Date('2026-12-07T03:00:00.000Z');
const grant={version:1,grantId:'general-preview-synthetic-five',repository:'AlphaActivities/fifth-client-synthetic',branch:'preview/cloudflare-fifth-demo',allowedRoots:['src/'],allowedFiles:[],referenceRepositories:catalog.snapshots.map(x=>x.repository),allowCreate:true,allowModify:true,allowDelete:false,maxFiles:64,maxTotalBytes:1048576,issuedAt:'2026-12-06T00:00:00.000Z',expiresAt:'2027-12-05T00:00:00.000Z',rules:{additionalSpend:0,productionAllowed:false,stagingOnlyAfterTests:true,noLiveCustomerDataWrites:true,requireAuthenticatedBrowserAcceptance:true}};
test('four architecture references are pinned by actual preview branch source commits',()=>{
 assert.equal(validateReferenceCatalog(catalog),true);
 assert.equal(catalog.snapshots.length,4);
 assert(catalog.snapshots.every(s=>/^[a-f0-9]{40}$/.test(s.commit)));
});
test('future client can inspect selected design patterns with explicit separate authorization',()=>{
 const s=selectReferenceArchitecture({catalog,grant,repositories:['AlphaActivities/Missy-dours-homes','AlphaActivities/Rodents-Extermination'],now});
 assert.equal(s.target,grant.repository);
 assert.equal(s.references.length,2);
 assert(s.references.every(r=>r.readOnly));
 assert.equal(s.limits.customerRecordsAllowed,false);
 assert(s.references[0].patterns.some(p=>p.name==='premium entrance motion'));
});
test('reference selection cannot read unknown or unauthorized repositories',()=>{
 assert.throws(()=>selectReferenceArchitecture({catalog,grant,repositories:['AlphaActivities/not-approved'],now}),/not separately authorized/);
 assert.throws(()=>selectReferenceArchitecture({catalog,grant:{...grant,referenceRepositories:[]},repositories:['AlphaActivities/Missy-dours-homes'],now}),/not separately authorized/);
});
test('catalog refuses secret content, auth/config paths and missing pin',()=>{
 const wrong=structuredClone(catalog);
 wrong.snapshots[0].patterns[0].files.push('src/auth/keys.tsx');
 assert.throws(()=>validateReferenceCatalog(wrong),/asset/);
 const missing=structuredClone(catalog);
 missing.snapshots[0].commit='head';
 assert.throws(()=>validateReferenceCatalog(missing),/snapshot/);
 const loose=structuredClone(catalog);
 loose.rules.copyCustomerRecords=true;
 assert.throws(()=>validateReferenceCatalog(loose),/safety/);
});
