import test from 'node:test';
import assert from 'node:assert/strict';
import {compileObjectiveDraft} from './objective-planner.mjs';
import {commitVerifiedPlan,registerSignedObjective} from './objective-registration.mjs';
const path='src/admin/main.tsx',css='src/admin/admin.css';
const manifest=()=>compileObjectiveDraft({batchId:'002',client:'mike',firstAssignmentId:11,
 objective:'Upgrade the private iPhone menu to a premium luxurious interface',
 sourceSha:'a'.repeat(40),
 sourceFiles:{[path]:'const menuVisualAnchor = "ready";',[css]:'.golden-menu { padding: 12px; }'},
 proposedTasks:[{objective:'Modernize mobile menu',
 acceptance:'Authenticated browser tests verify accessible open and close at 390 and 820 pixels',
 targets:[{path,anchor:'const menuVisualAnchor = "ready";',maxReplacementChars:200}]}]}).manifest;
const sha='b'.repeat(40);
const proof={authorized:true,batchId:'002',taskCount:1,productionAllowed:false};
const make=()=>{
 const db=new Map();
 let calls=0;
 const register=async({batchId,manifest,signerCommit})=>{
  calls++;
  const old=db.get(batchId);
  if(old&&JSON.stringify(old.manifest)!==JSON.stringify(manifest))return false;
  if(old&&old.approvalCommit!==signerCommit)return false;
  db.set(batchId,{batchId,manifest,approvalCommit:signerCommit,
   tasks:manifest.tasks.map(t=>({position:t.position,dependencies:t.dependsOn,status:'queued'}))});
  return true;
 };
 const readBack=async id=>structuredClone(db.get(id));
 return {db,register,readBack,get calls(){return calls}};
};
test('authorized internal registration persists exact assignment and recovers idempotently',async()=>{
 const db=make();const m=manifest();
 const args={proof,manifest:m,signerCommit:sha,register:db.register,readBack:db.readBack};
 const a=await commitVerifiedPlan(args);
 assert.deepEqual({status:a.status,batch:a.batchId,tasks:a.taskCount},{status:'registered',batch:'002',tasks:1});
 assert.match(a.manifestDigest,/^[a-f0-9]{64}$/);
 const b=await commitVerifiedPlan(args);
 assert.equal(a.manifestDigest,b.manifestDigest);
 assert.equal(db.db.size,1);assert.equal(db.calls,2);
});
test('unproven authorization does not touch Supabase port',async()=>{
 const db=make();
 await assert.rejects(commitVerifiedPlan({proof:{...proof,authorized:false},
  manifest:manifest(),signerCommit:sha,register:db.register,readBack:db.readBack}),/evidence/);
 assert.equal(db.calls,0);
});
test('signed registration with untrusted key cannot be accepted',async()=>{
 const db=make();
 await assert.rejects(registerSignedObjective({
  manifest:manifest(),signedGrant:{grant:{},signature:'forged'},publicKey:'bad',
  ledger:{version:1,revokedIds:[]},signerCommit:sha,
  register:db.register,readBack:db.readBack
 }));
 assert.equal(db.calls,0);
});
test('independent readback mismatch blocks claimed registration',async()=>{
 const db=make(),m=manifest();
 await assert.rejects(commitVerifiedPlan({proof,manifest:m,signerCommit:sha,register:db.register,
  readBack:async()=>({...await db.readBack('002'),approvalCommit:'c'.repeat(40)})}),/mismatch/);
});
test('an altered signed batch refuses immutable replay',async()=>{
 const db=make(),m=manifest();
 await commitVerifiedPlan({proof,manifest:m,signerCommit:sha,register:db.register,readBack:db.readBack});
 const altered=structuredClone(m);altered.tasks[0].objective='Different objective';
 await assert.rejects(commitVerifiedPlan({proof,manifest:altered,signerCommit:sha,
  register:db.register,readBack:db.readBack}),/declined/);
 assert.equal(db.db.size,1);
});
