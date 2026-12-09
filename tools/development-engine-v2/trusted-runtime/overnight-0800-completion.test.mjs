import assert from 'node:assert/strict';
import {test} from 'node:test';
import {overnight0800Colors,overnightVisualEvidenceDigest} from './overnight-0800-visual-evidence.mjs';
import {finishVerifiedOvernight0800} from './overnight-0800-completion.mjs';

async function fixture(){
 const base='61a05e351c739933f35bf91bd21533b20cedf89f',sha='a'.repeat(40);
 const digest='b'.repeat(64),stagingCommit='c'.repeat(40),manifestDigest='d'.repeat(64);
 const version='4996c9d2-56d7-4ea7-aadf-ffe7eea28d5a';
 const browser={passed:true,sha,base,digest,position:1,runId:123};
 const staging={state:'verified',sha:stagingCommit,version,runId:124};
 const widths=[390,820,1440];
 const samples=widths.map(width=>({width,rows:Object.entries(overnight0800Colors)
  .map(([kind,color])=>({kind,...color,width:'5px',pixelDigest:'e'.repeat(64)}))}));
 const proof={kind:'alpha-v2-authenticated-staging-visual',passed:true,ownerAuthenticated:true,
  assignmentId:'8018',commit:stagingCommit,version,candidateDigest:digest,candidateSha:sha,
  browserRunId:browser.runId,stagingRunId:staging.runId,widths,samples};
 const live={...proof,evidenceDigest:await overnightVisualEvidenceDigest(proof)};
 const grant={verified:true,revoked:false,batchId:'0800',manifestDigest,
  firstAssignmentId:8018,taskCount:1,windowStart:1,windowEnd:10,expiresAt:20,productionAllowed:false,additionalSpend:0};
 const writes=[];
 const ports={readCandidateAcceptance:async()=>browser,readStagingReceipt:async()=>staging,
  readAuthenticatedStagingAcceptance:async()=>live,verifyCurrentGrant:async()=>grant,readClock:async()=>5,
  finishExpected:async claim=>{writes.push(claim);return {status:'verified',
    assignmentId:'8018',digest,revision:2,leased:false};}};
 return {browser,staging,live,grant,writes,input:{ports,stagingCommit,
  candidate:{base,sha,digest},claim:{batchId:'0800',assignmentId:'8018',
    position:1,lease:version,manifestDigest,revision:1}}};
}

test('verified completion writes only after all independent receipts match',async()=>{
 const f=await fixture();
 assert.equal((await finishVerifiedOvernight0800(f.input)).status,'verified');
 assert.equal(f.writes.length,1);
 const r=f.writes[0].receipt;
 assert.equal(r.browserRunId,123);
 assert.equal(r.stagingRunId,124);
 assert.equal(r.authenticatedEvidenceDigest,f.live.evidenceDigest);
 assert.equal(f.writes[0].expectedRevision,1);
});

test('candidate, deployment, live browser and current grant mismatches fail before writing',async()=>{
 for(const alter of [f=>f.browser.digest='f'.repeat(64),f=>f.staging.sha='a'.repeat(40),
  f=>f.live.ownerAuthenticated=false,f=>f.live.widths=[390,820],f=>f.live.version='wrong',f=>f.live.browserRunId=42,
  f=>f.live.samples[1].rows[0].color='rgb(0, 0, 0)',f=>f.live.evidenceDigest='0'.repeat(64),
  f=>f.grant.revoked=true,f=>f.grant.productionAllowed=true,f=>f.grant.windowEnd=5]){
  const f=await fixture();
  alter(f);
  await assert.rejects(finishVerifiedOvernight0800(f.input),/does not match/);
  assert.equal(f.writes.length,0);
 }
});

test('database response without released lease is not verified completion',async()=>{
 const f=await fixture();
 f.input.ports.finishExpected=async()=>({status:'verified',assignmentId:'8018',
  digest:f.input.candidate.digest,revision:2,leased:true});
 await assert.rejects(finishVerifiedOvernight0800(f.input),/Durable overnight completion/);
});
