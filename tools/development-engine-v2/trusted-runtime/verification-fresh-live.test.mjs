import test from 'node:test';
import assert from 'node:assert/strict';
import {Buffer} from 'node:buffer';
import {freshVerificationTransport} from './verification-fresh-live.mjs';
const base='d2486b2cd3b26e17419c1e59a21d6b9cbe0398b4';
const workflow='.github/workflows/alpha-v2-verification-acceptance.yml';
const requestPath='tools/development-engine-v2/qa/verification-request.json';
const head='a'.repeat(40),parentTree='b'.repeat(40),newTree='c'.repeat(40),published='d'.repeat(40);
const workflowBlob='a36b64de311a5055d874c5266074f6bb644f8ded';
const approved={batchId:'998',client:'mike',policy:{additionalSpend:0,productionAllowed:false,noLiveCustomerDataWrites:true,stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,autonomousExecutionRequired:true},tasks:[{position:1,objective:'Synthetic browser verification',acceptance:'Pinned browser fixture only',dependsOn:[],execution:{mode:'verify-only',base,suite:'notification-healthy'}}]};
function fixture(){
 let current=head,stored=null,guards=0,writes=[],workflowSha=workflowBlob,mode='pass';
 const request=async(path,method='GET',body)=>{
  if(method!=='GET')writes.push({path,method,body});
  if(path.endsWith('/git/ref/heads/dev/development-engine-v2-results'))return {ref:'refs/heads/dev/development-engine-v2-results',object:{sha:current}};
  if(path.endsWith('/git/commits/'+base))return {sha:base};
  if(path.endsWith('/git/commits/'+head))return {sha:head,tree:{sha:parentTree}};
  if(path.endsWith('/git/trees')&&method==='POST'){stored=JSON.parse(body.tree[0].content);return {sha:newTree}};
  if(path.endsWith('/git/commits')&&method==='POST')return {sha:published,tree:{sha:newTree},parents:[{sha:head}]};
  if(path.endsWith('/git/refs/heads/dev/development-engine-v2-results')&&method==='PATCH'){current=published;return {updated:true}};
  if(path.includes('/contents/'+workflow+'?ref='))return {type:'file',encoding:'base64',sha:workflowSha,content:Buffer.from('pinned browser acceptance').toString('base64')};
  if(path.includes('/contents/'+requestPath+'?ref='))return {type:'file',encoding:'base64',sha:'e'.repeat(40),content:Buffer.from(JSON.stringify(stored)).toString('base64')};
  if(path.includes('/actions/runs?head_sha='))return {workflow_runs:mode==='absent'?[]:[{id:123,head_sha:published,head_branch:'dev/development-engine-v2-results',path:workflow,status:'completed',conclusion:mode==='failed'?'failure':'success'}]};
  if(path.endsWith('/actions/runs/123'))return {id:123,head_sha:published,head_branch:'dev/development-engine-v2-results',path:workflow,repository:{full_name:'AlphaActivities/aksarbenlocksmiths'},event:'push',status:'completed',conclusion:'success'};
  if(path.includes('/actions/runs/123/jobs'))return {total_count:1,jobs:[{name:'verification',status:'completed',conclusion:'success',steps:['Authorize independently registered verification request','Build pinned isolated preview','Run approved notification scenario'].map(name=>({name,status:'completed',conclusion:'success'}))}]};
  throw Error('Unexpected GitHub API route '+method+' '+path);
 };
 const transport=freshVerificationTransport(request,approved,async()=>{guards++});
 return {transport,writes,get stored(){return stored},get guards(){return guards},setWorkflowSha:s=>workflowSha=s,setMode:s=>mode=s};
}
test('scope-limited GitHub API request is independently accepted with matching run receipt',async()=>{
 const f=fixture();
 assert.equal((await f.transport.source(1)).sha,base);
 const submission=await f.transport.submit(1,'1'.repeat(32));
 assert.equal(submission.sha,published);
 assert.equal(f.guards,1);
 assert.deepEqual(f.writes.map(x=>x.method),['POST','POST','PATCH']);
 assert.equal(f.writes[0].body.tree[0].path,requestPath);
 const receipt=await f.transport.poll(submission);
 assert.equal(receipt.state,'passed');
 assert.equal(receipt.receipt.sha,published);
 assert.equal(receipt.receipt.runId,123);
 assert.equal(receipt.receipt.nonce,'1'.repeat(32));
});
test('absent browser run stays pending and never implies successful acceptance',async()=>{
 const f=fixture(),submission=await f.transport.submit(1,'2'.repeat(32));
 f.setMode('absent');
 assert.deepEqual(await f.transport.poll(submission),{state:'pending'});
});
test('failed browser run fails closed',async()=>{
 const f=fixture(),submission=await f.transport.submit(1,'3'.repeat(32));
 f.setMode('failed');
 assert.deepEqual(await f.transport.poll(submission),{state:'failed'});
});
test('unapproved workflow blob stops publication before a GitHub write',async()=>{
 const f=fixture();f.setWorkflowSha('f'.repeat(40));
 await assert.rejects(f.transport.submit(1,'4'.repeat(32)),/independently pinned/);
 assert.equal(f.writes.length,0);
});
test('changing a fresh verification request is rejected before GitHub writes',async()=>{
 const f=fixture();
 await assert.rejects(f.transport.submit(1,'short'),/Invalid fresh verification request/);
 assert.equal(f.writes.length,0);
});
