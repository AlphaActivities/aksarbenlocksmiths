import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,mkdirSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync,spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {pilotCandidateDigest} from './trusted-runtime/pilot-ci-adapter.mjs';
const prepare=fileURLToPath(new URL('./dynamic-ci-prepare.mjs',import.meta.url));
test('CI rejects unapproved source before writing candidate',async()=>{
 const root=mkdtempSync(join(tmpdir(),'alpha-scope-'));
 try{
 const app=join(root,'app');mkdirSync(join(app,'src/admin'),{recursive:true});
 const target=join(app,'src/admin/Settings.tsx');writeFileSync(target,'before');
 const git=(...args)=>execFileSync('git',args,{cwd:app,encoding:'utf8'}).trim();
 git('init');git('add','.');git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-m','fixture');
 const base=git('rev-parse','HEAD');
 const approved={batchId:'011',client:'mike',policy:{additionalSpend:0,productionAllowed:false,noLiveCustomerDataWrites:true,stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,autonomousExecutionRequired:true},tasks:[{position:1,objective:'Repair notification recovery',acceptance:'Recovery verified',dependsOn:[]}]};
 const files={'src/admin/Settings.tsx':'after'};
 const request={kind:'alpha-v2-dynamic-test',batchId:'011',client:'mike',position:1,base,files,digest:await pilotCandidateDigest(files)};
 const rp=join(root,'request.json'),ap=join(root,'approval.json');writeFileSync(rp,JSON.stringify(request));writeFileSync(ap,JSON.stringify(approved));
 const result=spawnSync(process.execPath,[prepare,rp,ap,app],{encoding:'utf8'});
 assert.notEqual(result.status,0);assert.match(result.stderr,/Assignment 011 source mismatch/);assert.equal(readFileSync(target,'utf8'),'before');assert.equal(git('status','--porcelain'),'');
 }finally{rmSync(root,{recursive:true,force:true});}
});
