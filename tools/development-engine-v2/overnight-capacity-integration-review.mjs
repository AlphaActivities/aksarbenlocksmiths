// Run against a separately reviewed signer checkout. Uses only an ephemeral key.
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync} from 'node:crypto';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {MAX_OVERNIGHT_ASSIGNMENTS} from './batch-identity.mjs';
import {runOvernightTick} from './overnight-tick-controller.mjs';
import {verifyOvernightV3Grant} from './trusted-runtime/overnight-v3-verifier.mjs';
import {projectOvernightCommandCenter} from './overnight-command-center-view.mjs';
import {validateOwnerOvernightSnapshot} from './command-center/overnight-owner-client.mjs';

if(!process.argv[2])throw Error('Provide the separate signer checkout path');
const signerPath=pathToFileURL(join(resolve(process.argv[2]),'signer/overnight-grant-v3.mjs')).href;
const {signOvernightGrantV3,assertOvernightGrantV3}=await import(signerPath);
const cap=MAX_OVERNIGHT_ASSIGNMENTS;
assert.equal(cap,1000);
const now=Date.parse('2026-12-09T05:00:00Z'),manifestDigest='d'.repeat(64),approvalCommit='c'.repeat(40);
const window={startsAt:'2026-12-09T04:00:00.000Z',endsAt:'2026-12-09T12:00:00.000Z'};
const grant={version:3,grantId:'mike-overnight-0800',repository:'AlphaActivities/aksarbenlocksmiths',
 client:'mike',batchId:'0800',allowedPaths:['src/admin/admin.css'],allowedModes:['approved-edits'],
 maxTasks:cap,firstAssignmentId:8000,sourceRef:'preview/cloudflare',sourceCommit:'a'.repeat(40),
 issuedAt:'2026-12-09T03:00:00.000Z',expiresAt:'2026-12-09T13:00:00.000Z',window,
 rules:{additionalSpend:0,productionAllowed:false,noLiveCustomerDataWrites:true,stagingOnlyAfterTests:true,
  stopOnUnverifiedFailure:true,autonomousExecutionRequired:true}};
const {privateKey,publicKey}=generateKeyPairSync('ed25519');
const entry=signOvernightGrantV3(grant,privateKey);
const expectedFingerprint=createHash('sha256').update(publicKey.export({format:'der',type:'spki'})).digest('hex');
const registered={batchId:'0800',manifestDigest,approvalCommit,registrationVerified:true,taskCount:cap,
 firstAssignmentId:8000,sourceCommit:grant.sourceCommit,sourceRef:grant.sourceRef,allowedPaths:grant.allowedPaths};
const verifyRegistration=registration=>verifyOvernightV3Grant({entry,publicKey,expectedFingerprint,
 ledger:{version:1,revokedIds:[]},signerCommit:approvalCommit,registered:registration,now:new Date(now)});
const authorization=verifyRegistration(registered);
assert.equal(authorization.taskCount,cap);
assert.throws(()=>assertOvernightGrantV3({...grant,maxTasks:cap+1}));
assert.throws(()=>verifyRegistration({...registered,taskCount:cap+1}));

const checkpoint={version:1,revision:0,batchId:'0800',manifestDigest,approvalCommit,window,
 maxAttemptsPerTask:3,remainingOperations:cap,maxSpendCents:0,spentCents:0,productionAllowed:false,
 liveCustomerWritesAllowed:false,tasks:Array.from({length:cap},(_,i)=>({position:i+1,assignmentId:String(8000+i),
  dependencies:i?[i]:[],status:'queued',attempts:0}))};
const ports={loadCheckpoint:async()=>checkpoint,verifyIndependentGrant:async()=>verifyRegistration(registered),
 readClock:async()=>now,reconcileLease:async()=>assert.fail('Unexpected reconciliation'),
 claimExpected:async request=>{
  const {position,expectedRevision,maxSpendCents,productionAllowed}=request;
  assert.equal(expectedRevision,checkpoint.revision);
  assert.equal(maxSpendCents,0);
  assert.equal(productionAllowed,false);
  assert.equal(checkpoint.tasks[position-1].status,'queued');
  if(position>1)assert.equal(checkpoint.tasks[position-2].status,'verified');
  return {state:'claimed',batchId:'0800',manifestDigest,position,lease:'synthetic-'+position};
 }};
for(const task of checkpoint.tasks){
 const result=await runOvernightTick({batchId:'0800',ports});
 assert.equal(result.position,task.position);
 assert.equal(result.assignmentId,task.assignmentId);
 task.status='verified';
 task.attempts=1;
 task.receipt={verified:true,digest:manifestDigest};
 checkpoint.revision++;
 checkpoint.remainingOperations--;
}
assert.equal((await runOvernightTick({batchId:'0800',ports})).completed,cap);
const display=projectOvernightCommandCenter({checkpoint,authorization,now});
assert.equal(display.phase,'complete');
const {total,queued,running,verified,retryable,blocked}=display;
const status={version:1,batchId:'0800',state:'registered',revision:checkpoint.revision,total,queued,
 running,verified,retryable,blocked,productionAllowed:false,additionalSpendCents:0};
assert.equal(validateOwnerOvernightSnapshot(status).verified,cap);
assert.throws(()=>validateOwnerOvernightSnapshot({...status,total:cap+1,verified:cap+1}));
console.log(JSON.stringify({ephemeralSigner:true,verifiedInMemory:verified,ownerViewTotal:total,
 position1001Rejected:true,liveExecution:false}));
