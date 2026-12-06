import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,createPublicKey,generateKeyPairSync,sign} from 'node:crypto';
import {activateStandingPreview} from './standing-preview-gateway.mjs';
import {prepareAssignmentDraft} from '../assignment-intake-draft.mjs';
const {privateKey,publicKey:pub}=generateKeyPairSync('ed25519');
const publicKey=pub.export({format:'pem',type:'spki'});
const expectedFingerprint=createHash('sha256').update(createPublicKey(publicKey).export({type:'spki',format:'der'})).digest('hex');
const grant={version:1,grantId:'mike-private-preview-v1',repository:'AlphaActivities/aksarbenlocksmiths',client:'mike',allowedPaths:['src/admin/Entrance.tsx','src/admin/admin.css'],allowedModes:['scoped-ai-multi','approved-edits'],maxTasks:2,issuedAt:'2026-12-06T00:00:00.000Z',expiresAt:'2027-12-06T00:00:00.000Z',rules:{additionalSpend:0,productionAllowed:false,stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,noLiveCustomerDataWrites:true,autonomousExecutionRequired:true}};
const anchors={'src/admin/Entrance.tsx':'<Bell size={16} aria-hidden="true" />','src/admin/admin.css':'.c1-launch-bell svg { flex: none; color: #e4c48d; }'};
const task={objective:'Improve loading screen notification',acceptance:'Quarantined browser tests at 390, 820, 1440, no production changes',dependsOn:[],execution:{mode:'scoped-ai-multi',base:'a'.repeat(40),targets:Object.entries(anchors).map(([path,anchor])=>({path,anchor,maxReplacementChars:1000}))}};
const manifest=prepareAssignmentDraft({batchId:'911',client:'mike',tasks:[task]}).manifest;
const entry={grant,signature:sign(null,Buffer.from(JSON.stringify(['alpha-v2-standing-preview',1,grant])),privateKey).toString('base64')};
const now=new Date('2026-12-06T17:00:00.000Z');
function harness(opts={}){
 const events=[];
 const ports={
  readSignedGrant:async()=>{events.push('grant');return opts.entry??entry;},
  readRevocations:async()=>{events.push('revocation');return opts.ledger??{version:1,revokedIds:[]};},
  readSourceAtCommit:async({path})=>{events.push('source');return opts.source??'prefix '+anchors[path]+' suffix';},
  registerManifest:async({manifest:m,manifestHash})=>{events.push('register');return opts.registerReceipt??{status:'registered',batchId:m.batchId,manifestHash};},
  dispatchWorkflow:async({instanceId})=>{events.push('dispatch');return opts.dispatchReceipt??{status:'created',instanceId};}
 };
 return {events,opts:{manifest,publicKey,expectedFingerprint,ports,now}};
}
test('signed standing policy executes guarded source preflight, registration, then dispatch',async()=>{const h=harness();const result=await activateStandingPreview(h.opts);assert.equal(result.status,'submitted');assert.equal(result.batchId,'911');assert.equal(result.productionAllowed,false);assert.deepEqual(h.events,['grant','revocation','source','source','register','dispatch']);});
test('untrusted or tampered signature fails before source or write',async()=>{const h=harness({entry:{grant:{...grant,maxTasks:3},signature:entry.signature}});await assert.rejects(activateStandingPreview(h.opts),/signature/);assert.deepEqual(h.events,['grant','revocation']);});
test('revoked permission fails before registration',async()=>{const h=harness({ledger:{version:1,revokedIds:['mike-private-preview-v1']}});await assert.rejects(activateStandingPreview(h.opts),/revoked/);assert.ok(!h.events.includes('register'));});
test('ambiguous source anchor rejects without registering',async()=>{const h=harness({source:anchors['src/admin/Entrance.tsx']+' ... '+anchors['src/admin/Entrance.tsx']});await assert.rejects(activateStandingPreview(h.opts),/ambiguous/);assert.ok(!h.events.includes('register'));});
test('incorrect immutable registration receipt blocks dispatch',async()=>{const h=harness({registerReceipt:{status:'registered',batchId:'911',manifestHash:'f'.repeat(64)}});await assert.rejects(activateStandingPreview(h.opts),/registration not verified/);assert.ok(!h.events.includes('dispatch'));});
test('permanent public key fingerprint is mandatory by default',async()=>{const h=harness();delete h.opts.expectedFingerprint;await assert.rejects(activateStandingPreview(h.opts),/signing key/);assert.ok(!h.events.includes('register'));});
test('disallowed production intent fails before write',async()=>{const h=harness();const m={...manifest,policy:{...manifest.policy,productionAllowed:true}};await assert.rejects(activateStandingPreview({...h.opts,manifest:m}),/Unauthorized batch/);assert.ok(!h.events.includes('register'));});
test('transport must implement every trusted action',async()=>{const h=harness();delete h.opts.ports.readRevocations;await assert.rejects(activateStandingPreview(h.opts),/Trusted standing activation/);assert.deepEqual(h.events,[]);});
