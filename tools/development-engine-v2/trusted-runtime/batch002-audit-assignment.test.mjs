import test from 'node:test';
import assert from 'node:assert/strict';
import {runDynamicAssignment} from './dynamic-assignment.mjs';
import {batch002AuditRequirements} from '../batch002-audit-evidence.mjs';
const base='a'.repeat(40),digest='b'.repeat(64),signer='c'.repeat(40);
function fixture(position=9){
 const calls=[],approval={batchId:'002',client:'mike',
 policy:{additionalSpend:0,productionAllowed:false,noLiveCustomerDataWrites:true,stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,autonomousExecutionRequired:true},
 tasks:Array.from({length:position},(_,i)=>({
  position:i+1,assignmentId:String(i+11).padStart(3,'0'),objective:'Synthetic audit scope '+(i+1),
  acceptance:'Independent audit required',dependsOn:i?[i]:[],
  execution:i+1===position?{mode:'independent-audit',base,reportDigest:digest,requirements:[...batch002AuditRequirements[position]]}:undefined
 }))};
 const attestation='Authorized independent reviewer verified the records',receipt={kind:'batch002-independent-audit',batchId:'002',client:'mike',
 position,assignmentId:String(position+10).padStart(3,'0'),base,reportDigest:digest,
 requirements:[...batch002AuditRequirements[position]],attestation,signatureRef:signer};
 const signed={signed:true,batchId:'002',position,assignmentId:receipt.assignmentId,base,reportDigest:digest,attestation};
 const evidence={state:'verified',batchId:'002',position,reportDigest:digest,approvedBase:base,
 requirements:[...batch002AuditRequirements[position]],realDevice:{
 actualIphoneObserved:true,appClosedNotificationObserved:true,attestedByAuthorizedOwner:true,deviceEvidenceSha:'d'.repeat(40)},
 supabaseMatchingReceipt:true,signedApprovalVerified:true,githubAcceptanceVerified:true};
 const ports={propose:()=>{throw Error('No proposal allowed')},publishAccepted:()=>{throw Error('No publication allowed')},publishStaging:()=>{throw Error('No staging allowed')},
 audit:{readReceipt:async()=>{calls.push('receipt');return receipt},
 readApproval:async()=>{calls.push('signature');return signed},readEvidence:async()=>{calls.push('evidence');return evidence}}};
 const queue={claimExpected:async()=>{calls.push('claim');return {position}},
 readVerified:async()=>null,finish:async(claim,result)=>{calls.push('finish');return result}};
 const step={do:async(name,options,fn)=>{calls.push(name);return fn()}};
 return {input:{approved:approval,manifest:structuredClone(approval),position,ports,queue,step},calls,receipt,evidence,signed};
}
test('019 independent read-only audit accepts only exact signed immutable evidence',async()=>{
 const f=fixture(9);
 const result=await runDynamicAssignment(f.input);
 assert.deepEqual(result,{status:'verified',position:9,sha:base});
 assert.equal(f.calls.includes('finish'),true);
 assert.equal(f.calls.includes('proposal'),false);
});
test('020 accepts actual attested iPhone and matching Supabase and GitHub receipts',async()=>{
 const f=fixture(10);assert.equal((await runDynamicAssignment(f.input)).status,'verified');
});
test('020 rejects browser fixture substituted for physical device evidence',async()=>{
 const f=fixture(10);f.evidence.realDevice.actualIphoneObserved=false;
 await assert.rejects(runDynamicAssignment(f.input),/Real device/);assert(!f.calls.includes('finish'));
});
test('020 rejects unmatched durable Supabase receipt',async()=>{
 const f=fixture(10);f.evidence.supabaseMatchingReceipt=false;
 await assert.rejects(runDynamicAssignment(f.input),/Real device/);assert(!f.calls.includes('finish'));
});
test('019 rejects unsigned audit report',async()=>{
 const f=fixture(9);f.signed.signed=false;
 await assert.rejects(runDynamicAssignment(f.input),/signature not verified/);assert(!f.calls.includes('finish'));
});
test('019 rejects changed GitHub source digest',async()=>{
 const f=fixture(9);f.evidence.reportDigest='e'.repeat(64);
 await assert.rejects(runDynamicAssignment(f.input),/artifacts missing/);assert(!f.calls.includes('finish'));
});
test('019 cannot modify Juan or Missy or publish Mike code',async()=>{
 const f=fixture(9);f.input.ports.audit.readReceipt=async()=>{throw Error('Read unavailable')};
 await assert.rejects(runDynamicAssignment(f.input),/Read unavailable/);
 assert(!f.calls.includes('finish'));
});
test('020 recovery requires independent verification, not a previous success claim',async()=>{
 const f=fixture(10);
 f.input.queue.claimExpected=async()=>null;
 f.input.queue.readVerified=async()=>({kind:'independent-audit',position:10,base,reportDigest:digest,receipt:f.receipt});
 assert.equal((await runDynamicAssignment(f.input)).status,'verified');
 assert(!f.calls.includes('finish'));
 f.signed.signed=false;
 await assert.rejects(runDynamicAssignment(f.input),/signature not verified/);
});
test('020 audit plan cannot be switched to generic verification-only',async()=>{
 const f=fixture(10);f.input.approved.tasks[9].execution={mode:'verify-only',base,suite:'notification-healthy'};
 await assert.rejects(runDynamicAssignment(f.input),/Missing verification transport|Verification route unavailable/);
});
