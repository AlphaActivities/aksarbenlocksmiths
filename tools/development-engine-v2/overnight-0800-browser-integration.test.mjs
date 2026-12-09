import test from 'node:test';
import assert from 'node:assert/strict';
import fixture from './requests/overnight-0800-disabled-registration.review.json' with {type:'json'};
import {prepareOvernight0800Candidate} from './trusted-runtime/overnight-0800-candidate.mjs';
import {overnight0800Envelope,overnight0800Registration,overnightBrowserBranch,overnightBrowserContext,
 overnightBrowserWorkflow,readOvernightBrowserReceipt,validateOvernight0800Envelope}
 from './trusted-runtime/overnight-0800-browser-receipt.mjs';
import {allowOvernight0800VisualRequest,collectOvernight0800StagingVisual} from './overnight-0800-staging-visual.mjs';

const registration=overnight0800Registration;
const {edits:[{path,before}]}=fixture.manifest.tasks[0].execution;
const now=Date.parse('2026-12-08T12:00:00Z');
const candidateInput={registration,now,files:{[path]:before},
 grant:{verified:true,revoked:false,batchId:'0800',manifestDigest:registration.manifestDigest,
  firstAssignmentId:8018,taskCount:1,productionAllowed:false,additionalSpend:0,
  windowStart:now-1,windowEnd:now+500,expiresAt:now+500}};
const commit='a'.repeat(40);

test('candidate browser gate rejects forged metadata or additional CSS',async()=>{
 const candidate=await prepareOvernight0800Candidate(candidateInput);
 const envelope=overnight0800Envelope(candidate);
 assert.deepEqual(await validateOvernight0800Envelope({...candidateInput,envelope}),candidate);
 for(const patch of [{assignmentId:'8019'},{manifestDigest:'b'.repeat(64)},{files:{[path]:before}},
  {files:{...envelope.files,'unapproved.txt':'x'}},{kind:'legacy'}]){
  await assert.rejects(validateOvernight0800Envelope({...candidateInput,envelope:{...envelope,...patch}}),
   /candidate mismatch/);
 }
});
test('only the exact accepted request and completed workflow can issue the candidate receipt',async()=>{
 const candidate=await prepareOvernight0800Candidate(candidateInput);
 const stored=overnight0800Envelope(candidate);
 const status={context:overnightBrowserContext,creator:{login:'github-actions[bot]'},
  state:'success',description:'Overnight v3 batch 0800 assignment 8018 position 1 passed',
  target_url:'https://github.com/AlphaActivities/aksarbenlocksmiths/actions/runs/175'};
 const run={id:175,head_sha:commit,head_branch:overnightBrowserBranch,path:overnightBrowserWorkflow,
  event:'push',status:'completed',conclusion:'success',repository:{full_name:'AlphaActivities/aksarbenlocksmiths'}};
 const read=(statusPatch={},runPatch={},storedPatch={})=>readOvernightBrowserReceipt({candidate,commit,
  request:async path=>{
   if(path.includes('/statuses?'))return [{...status,...statusPatch}];
   if(path.endsWith('/actions/runs/175'))return {...run,...runPatch};
   assert(path.endsWith('?ref='+commit));
   return {type:'file',encoding:'base64',content:Buffer.from(JSON.stringify({...stored,...storedPatch})).toString('base64')};
  }});
 assert.deepEqual(await read(),{state:'passed',receipt:{passed:true,sha:commit,base:candidate.base,
  digest:candidate.digest,position:1,runId:175}});
 assert.deepEqual(await read({state:'pending'}),{state:'pending'});
 assert.deepEqual(await read({state:'failure'}),{state:'failed'});
 await assert.rejects(read({}, {head_sha:'b'.repeat(40)}),/workflow identity/);
 await assert.rejects(read({target_url:'https://example.test/actions/runs/175'}),/workflow run URL/);
 await assert.rejects(read({}, {}, {files:{[path]:before}}),/differs from the exact candidate/);
});
const origin='https://aksarben-admin-review.gta-alpha-activities.workers.dev';
test('live browser denies CRM writes, external requests and customer detail routes',()=>{
 assert(allowOvernight0800VisualRequest('GET',origin+'/api/crm/queue'));
 assert(allowOvernight0800VisualRequest('GET',origin+'/admin/assets/index.css'));
 for(const [method,url] of [['POST',origin+'/api/crm/queue'],['GET',origin+'/api/crm/leads/any'],
  ['GET','https://production.example/admin/queue'],['GET',origin+'.example/admin/queue']])
  assert.equal(allowOvernight0800VisualRequest(method,url),false);
});
test('live collector samples only the border, validates both staging reads and requires owner auth',async()=>{
 const version='a'.repeat(8)+'-bbbb-cccc-dddd-'+'e'.repeat(12);
 const receipt={state:'verified',sha:commit,version,runId:176};
 const sessionState={cookies:['CF_Authorization','c1_access','c1_refresh'].map(name=>
  ({name,value:'synthetic',domain:new URL(origin).hostname,secure:true}))};
 const colors={urgent:['#ffb4b4','rgb(255, 180, 180)'],due:['#ffda94','rgb(255, 218, 148)'],
  scheduled:['#b1d9ff','rgb(177, 217, 255)']};
 let reads=0,closed=0;
 const browser={newContext:async options=>{
  assert.deepEqual(options.storageState.cookies.map(x=>x.name),['CF_Authorization','c1_access']);
  assert.equal(options.serviceWorkers,'block');
  return {close:async()=>closed++,route:async()=>{},
   request:{get:async(url,opts)=>{
    assert.equal(opts.maxRedirects,0);
    return {status:()=>200,url:()=>url,headers:()=>({'content-type':'application/json'}),json:async()=>({role:'josh_admin'})};
   }},
   newPage:async()=>({goto:async()=>({status:()=>200}),url:()=>origin+'/admin/queue',
    locator:selector=>{const [accent,color]=colors[selector.split('-').at(-1)];
     return {waitFor:async()=>{},scrollIntoViewIfNeeded:async()=>{},
      evaluate:async()=>({width:'5px',direction:'ltr',accent,color,x:20,y:30,sampleVisible:true})};},
    screenshot:async options=>{assert.deepEqual(options.clip,{x:20,y:30,width:2,height:6});
     return Buffer.from('synthetic cropped pixels');}
   })};
 }};
 const candidate={passed:true,position:1,sha:'c'.repeat(40),digest:'b'.repeat(64),runId:175};
 const input={browser,receipt,sessionState,candidate,readDeployment:async()=>{
  reads++;return {...receipt,accessRequired:true,trafficPercent:100};
 }};
 const proof=await collectOvernight0800StagingVisual(input);
 assert.equal(reads,2);
 assert.equal(proof.browserRunId,175);
 assert.equal(proof.stagingRunId,176);
 assert.equal(closed,3);
 assert.deepEqual(proof.widths,[390,820,1440]);
 assert(proof.samples.every(sample=>sample.rows.length===3));
 assert.match(proof.evidenceDigest,/^[a-f0-9]{64}$/);
 assert.equal(JSON.stringify(proof).includes('synthetic cropped pixels'),false);
 await assert.rejects(collectOvernight0800StagingVisual({...input,sessionState:{}}),/owner session/);
 await assert.rejects(collectOvernight0800StagingVisual({...input,readDeployment:async()=>
  ({...receipt,accessRequired:false,trafficPercent:100})}),/deployment unavailable/);
});
