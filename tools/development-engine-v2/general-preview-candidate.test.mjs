import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {checkGeneralPreviewGrant,safeGeneralPath,evaluateGeneralPreviewCandidate,prepareGeneralPreviewCandidate,verifyGeneralPreviewAuthorization} from './general-preview-candidate.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const now=new Date('2026-12-07T03:00:00.000Z');
const grant={version:1,grantId:'general-preview-synthetic-five',repository:'AlphaActivities/fifth-client-synthetic',branch:'preview/cloudflare-fifth-demo',allowedRoots:['src/','public/'],allowedFiles:['package.json'],referenceRepositories:['AlphaActivities/Missy-dours-homes'],allowCreate:true,allowModify:true,allowDelete:false,maxFiles:64,maxTotalBytes:1048576,issuedAt:'2026-12-06T00:00:00.000Z',expiresAt:'2027-12-05T00:00:00.000Z',rules:{additionalSpend:0,productionAllowed:false,stagingOnlyAfterTests:true,noLiveCustomerDataWrites:true,requireAuthenticatedBrowserAcceptance:true}};
const base='a'.repeat(40);
const app='export function App(){return <main>Earlier design</main>}\n';
const changes=[
 {op:'create',path:'src/pages/Dashboard.tsx',content:'export default function Dashboard(){return <h1>Demo dashboard</h1>}\n',beforeDigest:null},
 {op:'create',path:'src/pages/Leads.tsx',content:'export default function Leads(){return <h1>Demo leads</h1>}\n',beforeDigest:null},
 {op:'create',path:'src/styles/theme.css',content:':root { color-scheme: dark; }\n',beforeDigest:null},
 {op:'modify',path:'src/App.tsx',content:'export function App(){return <main>New demo dashboard</main>}\n',beforeDigest:sha(app)}
];
const baseFiles={'src/pages/Dashboard.tsx':null,'src/pages/Leads.tsx':null,'src/styles/theme.css':null,'src/App.tsx':app};
const input={grant,repository:grant.repository,branch:grant.branch,base,sourceSha:base,baseFiles,changes,now};
const scope=(override={})=>({...input,...override});

test('synthetic general grant is bounded to private preview and zero added spending',()=>assert.equal(checkGeneralPreviewGrant(grant,now),true));
test('autonomous plan can create several new files and edit one existing file in one transaction',()=>{
 const result=evaluateGeneralPreviewCandidate(input);
 assert.deepEqual(result.created,['src/pages/Dashboard.tsx','src/pages/Leads.tsx','src/styles/theme.css']);
 assert.deepEqual(result.modified,['src/App.tsx']);
 assert.equal(Object.keys(result.files).length,4);
 assert.match(result.digest,/^[a-f0-9]{64}$/);
 assert.deepEqual(evaluateGeneralPreviewCandidate(scope({changes:[...changes].reverse()})).digest,result.digest);
});
test('same engine accepts a one-file edit and 40 newly created page files when signed scope permits',()=>{
 const single=evaluateGeneralPreviewCandidate(scope({changes:[changes[3]],baseFiles:{'src/App.tsx':app}}));
 assert.equal(single.modified.length,1);
 const many=Array.from({length:40},(_,i)=>({op:'create',path:'src/pages/Demo'+i+'.tsx',content:'export default function Page(){return <div>Demo '+i+'</div>}\n',beforeDigest:null}));
 const source=Object.fromEntries(many.map(x=>[x.path,null]));
 assert.equal(evaluateGeneralPreviewCandidate(scope({changes:many,baseFiles:source})).created.length,40);
});
test('one specific file cannot be overwritten by pretending to create',()=>assert.throws(()=>evaluateGeneralPreviewCandidate(scope({changes:[{...changes[0],path:'src/App.tsx'}],baseFiles:{'src/App.tsx':app}})),/overwrite/));
test('existing file cannot be modified without a matching previous digest',()=>{
 assert.throws(()=>evaluateGeneralPreviewCandidate(scope({changes:[{...changes[3],beforeDigest:sha('stale')}],baseFiles:{'src/App.tsx':app}})),/stale source/);
 assert.throws(()=>evaluateGeneralPreviewCandidate(scope({changes:[{...changes[3],content:app}],baseFiles:{'src/App.tsx':app}})),/stale source/);
});
test('source tree and exact preview branch must match signed grant',()=>{
 assert.throws(()=>evaluateGeneralPreviewCandidate(scope({repository:'AlphaActivities/other-client'})),/checkout/);
 assert.throws(()=>evaluateGeneralPreviewCandidate(scope({branch:'main'})),/checkout/);
 assert.throws(()=>evaluateGeneralPreviewCandidate(scope({sourceSha:'b'.repeat(40)})),/checkout/);
});
test('protected files, secrets, traversal and cross-root edits cannot enter candidate',()=>{
 for(const path of ['../package.json','/src/App.tsx','src/../secrets.json','.github/workflows/publish.yml','src/.env','src/private/credentials.json','src/a\\b.tsx','src//file.ts','src/a/../../b.ts','dist/app.js']){
  assert.equal(safeGeneralPath(path),false,path);
 }
 for(const path of ['docs/README.md','src/components/.env.production','.github/workflows/deploy.yml']){
  assert.throws(()=>evaluateGeneralPreviewCandidate(scope({changes:[{...changes[0],path}],baseFiles:{[path]:null}})),/change rejected/);
 }
});
test('destructive operations and new spending are not covered by this preview grant',()=>{
 assert.throws(()=>evaluateGeneralPreviewCandidate(scope({changes:[{...changes[3],op:'delete'}]})),/change rejected/);
 assert.throws(()=>checkGeneralPreviewGrant({...grant,allowDelete:true},now),/grant/);
 assert.throws(()=>checkGeneralPreviewGrant({...grant,rules:{...grant.rules,additionalSpend:1}},now),/rules/);
 assert.throws(()=>checkGeneralPreviewGrant({...grant,branch:'main'},now),/grant/);
});
test('duplicate targets, missing source evidence and out-of-scope files fail closed',()=>{
 assert.throws(()=>evaluateGeneralPreviewCandidate(scope({changes:[changes[0],changes[0]]})),/change rejected/);
 assert.throws(()=>evaluateGeneralPreviewCandidate(scope({changes:[changes[0]],baseFiles:{}})),/source existence/);
 assert.throws(()=>evaluateGeneralPreviewCandidate(scope({changes:[{...changes[0],path:'src/app.js',unauthorized:1}],baseFiles:{'src/app.js':null}})),/change rejected/);
});
test('grant file count and byte budgets remain enforced',()=>{
 assert.throws(()=>evaluateGeneralPreviewCandidate(scope({grant:{...grant,maxFiles:1}})),/scope/);
 assert.throws(()=>evaluateGeneralPreviewCandidate(scope({grant:{...grant,maxTotalBytes:12}})),/budget/);
 assert.throws(()=>evaluateGeneralPreviewCandidate(scope({changes:[{...changes[0],content:'X'.repeat(262145)}]})),/file budget/);
});
test('Mike standing signature cannot authorize a general-preview capability',()=>{
 const mike={version:1,grantId:'mike-private-preview-v1',repository:'AlphaActivities/aksarbenlocksmiths',client:'mike',allowedPaths:['src/admin/Entrance.tsx','src/admin/admin.css'],allowedModes:['scoped-ai-multi','approved-edits'],maxTasks:2,issuedAt:'2026-12-06T00:00:00.000Z',expiresAt:'2027-12-06T00:00:00.000Z',rules:{additionalSpend:0,productionAllowed:false,stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,noLiveCustomerDataWrites:true,autonomousExecutionRequired:true}};
 const entry={grant:mike,signature:'LWeahLbkO3UYyHLmeEhCu8sozVM9KFJ+C4Y59DpzPL6x682Sd9dhLyH7ljDqwZqAVGT7R8HuRfezta6HN/UJDA=='};
 const publicKey='-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAXVmmPdq2M4jvCSwxrlRSImH8oFbZKh8sgRoO7Fvp8XE=\n-----END PUBLIC KEY-----\n';
 assert.throws(()=>verifyGeneralPreviewAuthorization({entry,publicKey,revocationLedger:{version:1,revokedIds:[]},now}),/signature/);
 assert.throws(()=>prepareGeneralPreviewCandidate({...input,entry,publicKey,revocationLedger:{version:1,revokedIds:[]}}),/signature/);
});
