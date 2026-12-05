import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, writeFile, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {pilotCandidateDigest} from './trusted-runtime/pilot-ci-adapter.mjs';
const script=fileURLToPath(new URL('./dynamic-ci-prepare.mjs',import.meta.url));
async function fixture(t){
 const root=await mkdtemp(join(tmpdir(),'dynamic-prep-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const app=join(root,'app');await mkdir(join(app,'src/admin'),{recursive:true});
 const git=(...args)=>execFileSync('git',args,{cwd:app,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 git('init');git('config','user.email','fixture@example.invalid');git('config','user.name','Fixture');
 await writeFile(join(app,'src/admin/Settings.tsx'),'old');await writeFile(join(app,'src/admin/admin.css'),'a{color:#fff}');
 git('add','.');git('commit','-m','fixture');
 const source=git('rev-parse','HEAD');
 const approved={batchId:'002',client:'mike',policy:{additionalSpend:0,productionAllowed:false,noLiveCustomerDataWrites:true,stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,autonomousExecutionRequired:true},tasks:[{position:1,objective:'Repair',acceptance:'Verified',dependsOn:[],execution:{mode:'approved-edits',base:source,edits:[{path:'src/admin/Settings.tsx',before:'old',after:'new'}]}}]};
 const envelope={kind:'alpha-v2-dynamic-test',batchId:'002',client:'mike',position:1,base:source,files:{'src/admin/Settings.tsx':'new'}};
 return {app,envelope,run:async()=>{envelope.digest=await pilotCandidateDigest(envelope.files);await writeFile(join(root,'request.json'),JSON.stringify(envelope));await writeFile(join(root,'approval.json'),JSON.stringify(approved));execFileSync(process.execPath,[script,join(root,'request.json'),join(root,'approval.json'),app],{stdio:'pipe'})}};
}
test('apply exact approved candidate',async t=>{const f=await fixture(t);await f.run();assert.equal(await readFile(join(f.app,'src/admin/Settings.tsx'),'utf8'),'new')});
for(const [name,change] of Object.entries({base:f=>f.envelope.base='a'.repeat(40),scope:f=>f.envelope.files={'package.json':'bad'},palette:f=>f.envelope.files={'src/admin/admin.css':'a{color:#000}'},unchanged:f=>f.envelope.files={'src/admin/Settings.tsx':'old'},dirty:async f=>writeFile(join(f.app,'src/admin/Settings.tsx'),'dirty')}))test('reject '+name,async t=>{const f=await fixture(t);await change(f);await assert.rejects(f.run())});
