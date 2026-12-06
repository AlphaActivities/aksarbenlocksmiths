import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,createPublicKey,generateKeyPairSync,sign} from 'node:crypto';
import {checkStandingAssignment,checkStandingGrant,verifyStandingAuthorization} from './standing-preview-policy.mjs';
import {prepareAssignmentDraft} from './assignment-intake-draft.mjs';

const now=new Date('2026-12-06T17:00:00.000Z');
const keys=generateKeyPairSync('ed25519');
const publicKey=keys.publicKey.export({type:'spki',format:'pem'});
const expectedFingerprint=createHash('sha256').update(createPublicKey(publicKey).export({type:'spki',format:'der'})).digest('hex');
const rules={additionalSpend:0,productionAllowed:false,stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,noLiveCustomerDataWrites:true,autonomousExecutionRequired:true};
const grant={version:1,grantId:'mike-private-preview-v1',repository:'AlphaActivities/aksarbenlocksmiths',client:'mike',allowedPaths:['src/admin/Entrance.tsx','src/admin/admin.css'],allowedModes:['scoped-ai-multi','approved-edits'],maxTasks:2,issuedAt:'2026-12-06T00:00:00.000Z',expiresAt:'2027-12-06T00:00:00.000Z',rules};
const plan={mode:'scoped-ai-multi',base:'a'.repeat(40),targets:[
 {path:'src/admin/Entrance.tsx',anchor:'<Bell size={16} aria-hidden="true" />',maxReplacementChars:1000},
 {path:'src/admin/admin.css',anchor:'.c1-launch-bell svg { flex: none; color: #e4c48d; }',maxReplacementChars:1000}
]};
const task={objective:'Make Mike entrance bell visual treatment clearer',acceptance:'Browser acceptance at 390 820 1440, quarantine until private staging',dependsOn:[],execution:plan};
const manifest=prepareAssignmentDraft({batchId:'911',client:'mike',tasks:[task]}).manifest;
const entry=grant=>({grant,signature:sign(null,Buffer.from(JSON.stringify(['alpha-v2-standing-preview',1,grant])),keys.privateKey).toString('base64')});
const args=(overrides={})=>({entry:entry(grant),publicKey,revocationLedger:{version:1,revokedIds:[]},manifest,now,expectedFingerprint,...overrides});
test('existing bounded AI mode is now available through draft intake',()=>{assert.equal(manifest.tasks[0].execution.mode,'scoped-ai-multi');assert.equal(manifest.policy.productionAllowed,false);assert.equal(prepareAssignmentDraft({batchId:'913',client:'mike',tasks:[task]}).authorizationRequired,true);});
test('valid independently signed standing grant accepts only safe private preview',()=>{assert.equal(checkStandingGrant(grant,now),true);assert.equal(checkStandingAssignment(grant,manifest,now),true);assert.deepEqual(verifyStandingAuthorization(args()),{authorized:true,grantId:'mike-private-preview-v1',batchId:'911',productionAllowed:false});});
test('signature tampering rejected',()=>{const changed={...grant,maxTasks:3};assert.throws(()=>verifyStandingAuthorization(args({entry:{grant:changed,signature:entry(grant).signature}})),/signature verification/);});
test('wrong permanent key fingerprint rejected',()=>assert.throws(()=>verifyStandingAuthorization(args({expectedFingerprint:'0'.repeat(64)})),/signing key/));
test('revocation and unavailable ledger fail closed',()=>{assert.throws(()=>verifyStandingAuthorization(args({revocationLedger:{version:1,revokedIds:['mike-private-preview-v1']}})),/revoked/);assert.throws(()=>verifyStandingAuthorization(args({revocationLedger:null})),/evidence missing/);});
test('expired or not yet issued grant rejected',()=>{assert.throws(()=>checkStandingGrant(grant,new Date('2028-01-01')),/inactive/);assert.throws(()=>checkStandingGrant(grant,new Date('2025-01-01')),/inactive/);});
test('production and spending cannot be delegated',()=>{for(const policy of [{...rules,productionAllowed:true},{...rules,additionalSpend:1}])assert.throws(()=>checkStandingGrant({...grant,rules:policy},now),/rules/);});
test('no extra path, unauthorized repo or client',()=>{for(const patch of [{allowedPaths:['src/admin/Entrance.tsx','src/admin/admin.css','.github/workflows/ci.yml']},{client:'juan'},{repository:'AlphaActivities/other'}])assert.throws(()=>checkStandingGrant({...grant,...patch},now));});
test('extra path in task is refused even if grant signature is valid',()=>{const candidate={...manifest,tasks:[{...manifest.tasks[0],execution:{...plan,targets:[{...plan.targets[0],path:'src/admin/Settings.tsx'},plan.targets[1]]}}]};assert.throws(()=>verifyStandingAuthorization(args({manifest:candidate})),/Standing file scope/);});
test('source replacement budget enforced',()=>{const changed={...plan,targets:plan.targets.map(x=>({...x,maxReplacementChars:4000}))};const candidate={...manifest,tasks:[{...manifest.tasks[0],execution:changed}]};assert.equal(checkStandingAssignment(grant,candidate,now),true);const three={...manifest,tasks:[...manifest.tasks,manifest.tasks[0],manifest.tasks[0]]};assert.throws(()=>checkStandingAssignment(grant,three,now),/scope rejected/);});
test('unsigned grant and malformed policy do not authorize',()=>{assert.throws(()=>verifyStandingAuthorization(args({entry:{grant,signature:''}})),/evidence/);assert.throws(()=>checkStandingGrant({...grant,privilege:'admin'},now),/identity/);});
test('intake refuses unapproved targets and excessive patch sizes',()=>{assert.throws(()=>prepareAssignmentDraft({batchId:'912',client:'mike',tasks:[{...task,execution:{...plan,targets:[{...plan.targets[0],path:'.github/workflows/x.yml'},plan.targets[1]]}}]}));const tooLarge={mode:'approved-edits',base:'a'.repeat(40),edits:[{path:'src/admin/Entrance.tsx',before:'a',after:'b'.repeat(17000)}]};assert.throws(()=>prepareAssignmentDraft({batchId:'912',client:'mike',tasks:[{...task,execution:tooLarge}]}));});
