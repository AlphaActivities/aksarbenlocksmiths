import test from 'node:test';
import assert from 'node:assert/strict';
import {makeStandingOwnerGitHubReaders} from './mike-standing-owner-github-readers.review.mjs';
const signer='AlphaActivities/alpha-v2-independent-signer',engine='AlphaActivities/aksarbenlocksmiths',head='a'.repeat(40),owner=208182325;
const approved={state:'approved',user:{id:owner},environments:[{name:'alpha-v2-signing'}],comment:'APPROVE STANDING MIKE 8019 '+ 'a'.repeat(64)};
const base=async url=>{
 const s=url.includes(signer),repo=s?signer:engine,id=s?20:1;
 if(url.includes('/approvals'))return [approved];
 if(url.includes('/jobs?')){const names=s?['preflight','sign','prepare-publication']:['recovery-contract','capacity-ledger'];return {total_count:names.length,jobs:names.map(name=>({name,run_id:id,status:'completed',conclusion:'success',completed_at:'2026-12-20T00:00:00Z'}))};}
 if(url.includes('/actions/runs/'))return {id,repository:{full_name:repo},run_attempt:1,status:'completed',conclusion:'success',event:s?'workflow_dispatch':'pull_request',head_branch:'main',head_sha:head,actor:{id:owner},triggering_actor:{id:owner},workflow_id:s?100:456844118};
 if(url.includes('/git/ref/'))return {ref:'refs/heads/main',object:{type:'commit',sha:head}};
 if(url.includes('/contents/')){assert(url.includes('policies/mike-owner-policy-v2.signed.json'));const path=url.split('/contents/')[1].split('?')[0];return {path,type:'file',encoding:'base64',content:Buffer.from(JSON.stringify({fixture:true})).toString('base64')};}
 throw Error('Unexpected url');
};
const fixture=(change=(_url,data)=>data)=>makeStandingOwnerGitHubReaders({fetchAuthenticated:async(url,opts)=>{assert.equal(opts.method,'GET');return {ok:true,json:async()=>change(url,structuredClone(await base(url)))};}});
test('read exact machine and protected owner results without fabricating approval timestamp',async()=>{const r=fixture();assert.equal((await r.readWorkflowRun(1)).conclusion,'success');const a=await r.readProtectedApproval(20);assert.equal(a.comment,approved.comment);assert.equal(a.approvedAt,undefined);assert.equal(await r.readSignerHead(),head);assert.deepEqual(await r.readOwnerEnvelopeAt(head),{fixture:true});});
for(const [name,fn] of [['owner mismatch',x=>x[0].user.id=1],['wrong environment',x=>x[0].environments[0].name='other'],['duplicate approval',x=>x.push(x[0])]])test('reject '+name,async()=>assert.rejects(()=>fixture((u,d)=>{if(u.includes('/approvals'))fn(d);return d;}).readProtectedApproval(20)));
test('reject unsuccessful job',async()=>assert.rejects(()=>fixture((u,d)=>{if(u.includes('/jobs?'))d.jobs[0].conclusion='failure';return d;}).readWorkflowRun(1)));
test('reject rerun',async()=>assert.rejects(()=>fixture((u,d)=>{if(u.endsWith('/runs/20'))d.run_attempt=2;return d;}).readProtectedApproval(20)));
test('reject wrong actor or branch',async()=>{for(const patch of [{head_branch:'review'},{triggering_actor:{id:1}}])await assert.rejects(()=>fixture((u,d)=>u.endsWith('/runs/20')?{...d,...patch}:d).readProtectedApproval(20));});
test('reject invalid signer ref',async()=>assert.rejects(()=>fixture().readOwnerEnvelopeAt('main')));
