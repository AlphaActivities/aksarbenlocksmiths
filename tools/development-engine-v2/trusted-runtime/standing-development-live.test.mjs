import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {compileObjectiveDraft} from '../objective-planner.mjs';
import {readStandingDevelopmentJson,requireSignedDevelopmentManifest} from './standing-development-live.mjs';

test('registry rejects arbitrary paths before network',async()=>{
 let calls=0;
 await assert.rejects(readStandingDevelopmentJson('../secret',async()=>{calls++;throw Error('Network should not run')}),/path rejected/);
 assert.equal(calls,0);
});
test('the protected registry refuses missing grant rather than enabling unsigned development',async()=>{
 await assert.rejects(readStandingDevelopmentJson('mike-private-visual-v2.signed.json',
  async()=>({ok:false,status:404})),/unavailable/);
});
test('signed registry always refuses redirected responses',async()=>{
 let options;
 await assert.rejects(readStandingDevelopmentJson('revocations.json',async(_,opts)=>{
  options=opts;return {ok:false,status:302};
 }),/unavailable/);
 assert.equal(options.redirect,'manual');
 assert.equal(options.cache,'no-store');
});
test('invalid JSON, arrays and oversized replies are rejected',async()=>{
 for(const body of ['not-json','[]','x'.repeat(16001)]){
  await assert.rejects(readStandingDevelopmentJson('revocations.json',
   async()=>({ok:true,status:200,text:async()=>body})));
 }
});
test('missing verified signing key blocks authorization before reading grant',async()=>{
 let called=false;
 await assert.rejects(requireSignedDevelopmentManifest({
  manifest:{batchId:'002'},publicKey:'',read:async()=>{called=true;return {}}
 }),/key absent/);
 assert.equal(called,false);
});
test('a synthetic matching Ed25519 grant verifies without granting live approval',async()=>{
 const {privateKey,publicKey}=generateKeyPairSync('ed25519');
 const expectedFingerprint=createHash('sha256')
  .update(publicKey.export({type:'spki',format:'der'})).digest('hex');
 const grant={
  version:2,grantId:'mike-private-visual-v2',
  repository:'AlphaActivities/aksarbenlocksmiths',client:'mike',batchId:'002',
  allowedPaths:['src/admin/main.tsx','src/admin/admin.css'],
  allowedModes:['scoped-ai-multi','approved-edits'],
  maxTasks:300,issuedAt:'2026-12-07T00:00:00.000Z',
  expiresAt:'2027-12-07T00:00:00.000Z',
  rules:{additionalSpend:0,productionAllowed:false,noLiveCustomerDataWrites:true,
   stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,autonomousExecutionRequired:true}
 };
 const m=compileObjectiveDraft({
  batchId:'002',client:'mike',firstAssignmentId:11,
  objective:'Create a visibly refined premium mobile navigation menu',
  sourceSha:'a'.repeat(40),
  sourceFiles:{
   'src/admin/main.tsx':'const privateHamburger = "ready";',
   'src/admin/admin.css':'.privateHamburger { color: gold; }'
  },
  proposedTasks:[{
   objective:'Animate the hamburger button',
   acceptance:'Verify accessible open and close and independent mobile browser screenshots',
   targets:[{path:'src/admin/main.tsx',
    anchor:'const privateHamburger = "ready";',maxReplacementChars:200}]
  }]
 }).manifest;
 const entry={grant,signature:sign(null,
  Buffer.from(JSON.stringify(['alpha-v2-standing-development',2,grant])),
  privateKey).toString('base64')};
 const reader=async name=>name.endsWith('signed.json')?entry:{version:1,revokedIds:[]};
 const authorized=await requireSignedDevelopmentManifest({
  manifest:m,publicKey,read:reader,
  now:new Date('2026-12-08T00:40:00.000Z'),
  expectedFingerprint
 });
 assert.equal(authorized.authorized,true);
 assert.equal(authorized.taskCount,1);
 await assert.rejects(requireSignedDevelopmentManifest({
  manifest:m,publicKey,read:reader,
  now:new Date('2026-12-08T00:40:00.000Z')
 }),/Unknown independent signing authority/);
 await assert.rejects(requireSignedDevelopmentManifest({
  manifest:m,publicKey,read:async name=>name.endsWith('signed.json')?entry:{version:1,revokedIds:[grant.grantId]},
  now:new Date('2026-12-08T00:40:00.000Z'),expectedFingerprint
 }),/revoked/);
});
