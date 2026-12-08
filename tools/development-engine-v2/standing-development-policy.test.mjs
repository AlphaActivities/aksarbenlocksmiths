import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,createHash,sign} from 'node:crypto';
import {compileObjectiveDraft} from './objective-planner.mjs';
import {checkDevelopmentGrant,checkDevelopmentAssignment,verifyStandingDevelopmentAuthorization} from './standing-development-policy.mjs';
const {privateKey,publicKey}=generateKeyPairSync('ed25519');
const fingerprint=createHash('sha256').update(publicKey.export({type:'spki',format:'der'})).digest('hex');
const now=new Date('2026-12-07T12:00:00Z');
const grant={
 version:2,grantId:'mike-private-visual-v2',repository:'AlphaActivities/aksarbenlocksmiths',client:'mike',batchId:'002',
 allowedPaths:['src/admin/main.tsx','src/admin/admin.css'],allowedModes:['scoped-ai-multi','approved-edits'],maxTasks:300,
 issuedAt:'2026-12-06T00:00:00.000Z',expiresAt:'2027-12-06T00:00:00.000Z',
 rules:{additionalSpend:0,productionAllowed:false,noLiveCustomerDataWrites:true,
 stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,autonomousExecutionRequired:true}
};
const files={
 'src/admin/main.tsx':'before\nconst trustedMenuAnchor = "ready";\nafter',
 'src/admin/admin.css':'.private-menu-glyph { color: #ab9754; }'
};
const task=()=>({objective:'Premium mobile nav button and drawer',
 acceptance:'Independent authenticated browser open close and CSS verification at 390 and 820 pixels',
 targets:[{path:'src/admin/main.tsx',anchor:'const trustedMenuAnchor = "ready";',maxReplacementChars:150},
 {path:'src/admin/admin.css',anchor:'.private-menu-glyph { color: #ab9754; }',maxReplacementChars:150}]});
const manifest=()=>compileObjectiveDraft({batchId:'002',client:'mike',
 objective:'Improve the premium mobile hamburger menu styling',
 sourceSha:'a'.repeat(40),sourceFiles:files,proposedTasks:[task()],firstAssignmentId:11}).manifest;
const entry=()=>({grant:structuredClone(grant),signature:sign(null,Buffer.from(JSON.stringify(['alpha-v2-standing-development',2,grant])),privateKey).toString('base64')});
const input=()=>({entry:entry(),publicKey,ledger:{version:1,revokedIds:[]},manifest:manifest(),now,expectedFingerprint:fingerprint});
test('independent synthetic signer authorizes only a bounded visual plan',()=>{
 assert.equal(checkDevelopmentGrant(grant,now),true);
 assert.equal(checkDevelopmentAssignment(grant,manifest(),now),true);
 const x=verifyStandingDevelopmentAuthorization(input());
 assert.equal(x.authorized,true);assert.equal(x.taskCount,1);assert.equal(x.productionAllowed,false);
});
test('the actual permanent signer fingerprint is still enforced',()=>{
 const x=input();delete x.expectedFingerprint;
 assert.throws(()=>verifyStandingDevelopmentAuthorization(x),/Unknown independent signing authority/);
});
for(const [name,mutate] of Object.entries({
 forgedSignature:x=>x.entry.signature='AAAA',
 revoked:x=>x.ledger.revokedIds.push('mike-private-visual-v2'),
 wrongPath:x=>x.manifest.tasks[0].execution.targets[0].path='netlify/functions/crm.mjs',
 production:x=>x.manifest.policy.productionAllowed=true,
 spending:x=>x.manifest.policy.additionalSpend=1,
 unknownBatch:x=>x.manifest.batchId='003',
 wrongClient:x=>x.manifest.client='juan',
 expired:x=>x.now=new Date('2028-01-01T00:00:00Z'),
 future:x=>x.now=new Date('2024-01-01T00:00:00Z'),
 extraAuthority:x=>x.entry.grant.productionAllowed=true
}))test('standing authorization fails closed for '+name,()=>{
 const x=input();mutate(x);
 assert.throws(()=>verifyStandingDevelopmentAuthorization(x));
});
test('forged grant scope cannot authorize new backend file even with a matching new test signature',()=>{
 const changed=structuredClone(grant);changed.allowedPaths.push('netlify/functions/crm.mjs');
 const e={grant:changed,signature:sign(null,Buffer.from(JSON.stringify(['alpha-v2-standing-development',2,changed])),privateKey).toString('base64')};
 assert.throws(()=>verifyStandingDevelopmentAuthorization({...input(),entry:e}),/scope/);
});
test('standing grant does not allow exceeding maximum task count',()=>{
 const m=manifest();m.tasks=Array.from({length:301},(_,i)=>({...m.tasks[0],position:i+1,assignmentId:String(i+11).padStart(3,'0'),dependsOn:i?[i]:[]}));
 assert.throws(()=>checkDevelopmentAssignment(grant,m,now),/outside standing grant/);
});
