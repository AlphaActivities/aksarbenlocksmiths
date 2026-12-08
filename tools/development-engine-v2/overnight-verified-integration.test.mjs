import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {runOvernightTick} from './overnight-tick-controller.mjs';
import {makeRegisteredCheckpointPorts} from './trusted-runtime/overnight-checkpoint-guard.mjs';
import {makeOvernightClaimPorts} from './trusted-runtime/overnight-claim-postgres.mjs';
import {verifyOvernightV3Grant} from './trusted-runtime/overnight-v3-verifier.mjs';

// Synthetic in-memory integration, no production credentials, signer or DB writes.
const instant=Date.parse('2026-12-09T05:00:00Z');
const manifestDigest='a'.repeat(64),approvalCommit='d'.repeat(40);
function fixture(){
 const {privateKey,publicKey}=generateKeyPairSync('ed25519');
 const expectedFingerprint=createHash('sha256').update(
  publicKey.export({type:'spki',format:'der'})).digest('hex');
 const grant={version:3,grantId:'mike-overnight-0800',
  repository:'AlphaActivities/aksarbenlocksmiths',client:'mike',batchId:'0800',
  allowedPaths:['src/admin/main.tsx'],allowedModes:['approved-edits'],
  maxTasks:1,firstAssignmentId:8000,sourceRef:'preview/cloudflare',
  sourceCommit:'e'.repeat(40),issuedAt:'2026-12-09T03:00:00Z',
  expiresAt:'2026-12-09T13:00:00Z',
  window:{startsAt:'2026-12-09T04:00:00Z',endsAt:'2026-12-09T12:00:00Z'},
  rules:{additionalSpend:0,productionAllowed:false,noLiveCustomerDataWrites:true,
   stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,autonomousExecutionRequired:true}};
 const entry={grant,signature:sign(null,Buffer.from(
  JSON.stringify(['alpha-v2-overnight',3,grant])),privateKey).toString('base64')};
 const registered={batchId:'0800',manifestDigest,approvalCommit,
  registrationVerified:true,taskCount:1,firstAssignmentId:8000,
  sourceCommit:'e'.repeat(40),sourceRef:'preview/cloudflare',
  allowedPaths:['src/admin/main.tsx']};
 const checkpoint={version:1,revision:0,batchId:'0800',manifestDigest,approvalCommit,
  tasks:[{position:1,assignmentId:'8000',dependencies:[],status:'queued',attempts:0}],
  window:{startsAt:'2026-12-09T04:00:00Z',endsAt:'2026-12-09T12:00:00Z'},
  maxAttemptsPerTask:3,remainingOperations:10,maxSpendCents:0,spentCents:0,
  productionAllowed:false,liveCustomerWritesAllowed:false};
 const ledger={version:1,revokedIds:[]},calls=[];
 const loader=makeRegisteredCheckpointPorts({
  readCheckpoint:async batchId=>{calls.push('checkpoint');assert.equal(batchId,'0800');return checkpoint},
  readRegistered:async({batchId})=>{calls.push('registration');assert.equal(batchId,'0800');return registered}
 });
 const ports={...loader,
  verifyIndependentGrant:async({batchId,manifestDigest:digest})=>{
   calls.push('verify-grant');assert.equal(batchId,'0800');assert.equal(digest,manifestDigest);
   return verifyOvernightV3Grant({entry,publicKey,ledger,signerCommit:approvalCommit,
    registered,now:new Date(instant),expectedFingerprint});
  },
  readClock:async()=>{calls.push('clock');return instant},
  claimExpected:async args=>{calls.push('claim');
   assert.equal(args.assignmentId,'8000');assert.equal(args.expectedRevision,0);
   assert.equal(args.maxSpendCents,0);assert.equal(args.productionAllowed,false);
   return {state:'claimed',batchId:'0800',manifestDigest,position:1,lease:'synthetic-lease'};
  },
  reconcileLease:async()=>{calls.push('reconcile');throw Error('Unexpected reconcile')}
 };
 return {entry,grant,registered,checkpoint,ledger,calls,ports};
}
test('ephemeral signed grant, registered checkpoint and one atomic claim compose safely',async()=>{
 const f=fixture();
 const x=await runOvernightTick({batchId:'0800',ports:f.ports});
 assert.deepEqual(x,{state:'claimed',batchId:'0800',position:1,
  assignmentId:'8000',lease:'synthetic-lease'});
 assert.deepEqual(f.calls.slice(2),['verify-grant','clock','claim']);
});
test('revoked independently signed grant never reaches claim',async()=>{
 const f=fixture();f.ledger.revokedIds=['mike-overnight-0800'];
 await assert.rejects(runOvernightTick({batchId:'0800',ports:f.ports}),/Independent overnight grant/);
 assert(!f.calls.includes('claim'));
});
test('tampered durable checkpoint fails before verification or claim',async()=>{
 const f=fixture();f.checkpoint.manifestDigest='b'.repeat(64);
 await assert.rejects(runOvernightTick({batchId:'0800',ports:f.ports}),/not bound/);
 assert(!f.calls.includes('verify-grant')&&!f.calls.includes('claim'));
});
test('invalid legacy batch cannot read the protected registration',async()=>{
 const f=fixture();
 await assert.rejects(runOvernightTick({batchId:'002',ports:f.ports}),/batch identity/);
 assert.deepEqual(f.calls,[]);
});

test('synthetic signed grant crosses actual guarded SQL adapter and durable claim transport',async()=>{
 const f=fixture(),statements=[];
 const sqlFactory=(connection,options)=>{
  assert.equal(connection,'postgres://synthetic.invalid/unused');
  assert.equal(options.prepare,false);
  const sql=async(strings,...values)=>{
   const statement=strings.join('?');statements.push(statement);
   if(statement.includes('overnight_read_checkpoint')){
    assert.deepEqual(values,['0800']);
    return [{batch_id:'0800',checkpoint:f.checkpoint}];
   }
   if(statement.includes('overnight_claim_expected')){
    assert.equal(values[0],'0800');assert.equal(values[1],manifestDigest);
    return [{state:'claimed',batch_id:'0800',manifest_digest:manifestDigest,
     task_position:1,lease:'synthetic-durable-claim'}];
   }
   throw Error('Unexpected protected SQL operation');
  };
  sql.end=async()=>{statements.push('closed')};
  return sql;
 };
 const env={ALPHA_V2_QUEUE:{connectionString:'postgres://synthetic.invalid/unused'}};
 const db=makeOvernightClaimPorts({env,postgresFactory:sqlFactory,enabled:true});
 const loader=makeRegisteredCheckpointPorts({
  readCheckpoint:db.loadCheckpoint,
  readRegistered:async({batchId})=>{assert.equal(batchId,'0800');return f.registered}
 });
 const ports={...f.ports,...loader,claimExpected:db.claimExpected,
  reconcileLease:db.reconcileLease};
 const result=await runOvernightTick({batchId:'0800',ports});
 assert.deepEqual(result,{state:'claimed',batchId:'0800',position:1,
  assignmentId:'8000',lease:'synthetic-durable-claim'});
 assert.equal(statements.filter(s=>s.includes('overnight_read_checkpoint')).length,1);
 assert.equal(statements.filter(s=>s.includes('overnight_claim_expected')).length,1);
 assert.equal(statements.filter(s=>s==='closed').length,2);
});
test('disabled protected SQL adapter cannot claim even with a synthetic valid grant',async()=>{
 const f=fixture(),connections=[];
 const env={ALPHA_V2_QUEUE:{connectionString:'postgres://synthetic.invalid/unused'}};
 const db=makeOvernightClaimPorts({env,postgresFactory:()=>{connections.push(1);throw Error('Unexpected connect')}});
 const loader=makeRegisteredCheckpointPorts({
  readCheckpoint:db.loadCheckpoint,readRegistered:async()=>f.registered
 });
 await assert.rejects(runOvernightTick({batchId:'0800',ports:{
  ...f.ports,...loader,claimExpected:db.claimExpected,reconcileLease:db.reconcileLease
 }}),/database operations are disabled/);
 assert.deepEqual(connections,[]);
});
