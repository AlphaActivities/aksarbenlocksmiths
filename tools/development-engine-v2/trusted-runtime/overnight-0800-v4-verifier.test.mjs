import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {verifyOvernight0800V4,readPublishedOvernight0800V4} from './overnight-0800-v4-verifier.mjs';
const {publicKey,privateKey}=generateKeyPairSync('ed25519');
const fingerprint=createHash('sha256').update(publicKey.export({type:'spki',format:'der'})).digest('hex');
const signedCommit='f'.repeat(40),manifestDigest='78851cb53b64ae7093ffbac11a244028621caea358011f0b9e5f22992485e5b9';
const grant=()=>({
 version:4,grantId:'mike-overnight-0800-reissue-1',reapprovalOf:'mike-overnight-0800',
 repository:'AlphaActivities/aksarbenlocksmiths',client:'mike',batchId:'0800',
 allowedPaths:['src/admin/admin.css'],allowedModes:['approved-edits'],
 maxTasks:1,firstAssignmentId:8018,sourceRef:'preview/cloudflare',
 sourceCommit:'94ec26a7f0536afd42c9a94df73162225de783b5',
 manifestDigest,
 issuedAt:'2026-12-09T01:30:00.000Z',expiresAt:'2026-12-11T01:30:00.000Z',
 window:{startsAt:'2026-12-09T02:00:00.000Z',endsAt:'2026-12-09T18:00:00.000Z'},
 verification:{method:'private-worker-service-assets-v1',target:'aksarben-admin-review',
  entrypoint:'PrivateVisualAssets',dataMode:'synthetic-queue',
  evidenceKind:'alpha-v2-service-bound-staging-visual',
  sourceWorkerVersion:'85c2897e-33e2-40ca-900c-b820b4cdaa9c'},
 rules:{additionalSpend:0,productionAllowed:false,noLiveCustomerDataWrites:true,
  stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,autonomousExecutionRequired:true}
});
const registry=()=>({batchId:'0800',manifestDigest,approvalCommit:signedCommit,
 registrationVerified:true,taskCount:1,firstAssignmentId:8018,
 sourceCommit:'94ec26a7f0536afd42c9a94df73162225de783b5',
 sourceRef:'preview/cloudflare',allowedPaths:['src/admin/admin.css'],
 verificationMethod:'private-worker-service-assets-v1',
 sourceWorkerVersion:'85c2897e-33e2-40ca-900c-b820b4cdaa9c'});
const ledger=()=>({version:1,revokedIds:[]});
const entry=g=>({grant:g,signature:sign(null,
 Buffer.from(JSON.stringify(['alpha-v2-overnight',4,g])),privateKey).toString('base64')});
const now=new Date('2026-12-09T10:00:00.000Z');
const validate=(g=grant(),r=registry(),l=ledger(),time=now)=>
 verifyOvernight0800V4({entry:entry(g),ledger:l,registered:r,
 signerCommit:signedCommit,publicKey,expectedFingerprint:fingerprint,now:time});
test('v4 binds one assignment, original source and synthetic staging method to signed owner scope',()=>{
 const good=validate();
 assert.equal(good.assignmentId,'8018');
 assert.equal(good.productionAllowed,false);
 assert.equal(good.verificationMethod,'private-worker-service-assets-v1');
 assert.equal(good.sourceWorkerVersion,registry().sourceWorkerVersion);
});
for(const [label,mutate] of Object.entries({
 extraTask:x=>x.g.maxTasks=2,
 otherAssignment:x=>x.g.firstAssignmentId=8019,
 expandedFile:x=>x.g.allowedPaths.push('.env'),
 liveCustomer:x=>x.g.verification.dataMode='live-customer',
 otherVerifier:x=>x.g.verification.method='owner-cookie',
 otherSource:x=>x.g.sourceCommit='a'.repeat(40),
 otherWorker:x=>x.r.sourceWorkerVersion='a'.repeat(8)+'-aaaa-aaaa-aaaa-'+'a'.repeat(12),
 unregistered:x=>x.r.registrationVerified=false,
 changedManifest:x=>x.r.manifestDigest='bad',
 forgedGrantDigest:x=>x.g.manifestDigest='0'.repeat(64),
 wrongSigner:x=>x.r.approvalCommit='b'.repeat(40),
 spending:x=>x.g.rules.additionalSpend=1,
 production:x=>x.g.rules.productionAllowed=true,
 revocation:x=>x.l.revokedIds.push('mike-overnight-0800-reissue-1')
}))test('v4 verifier rejects '+label,()=>{
 const x={g:grant(),r:registry(),l:ledger()};
 mutate(x);assert.throws(()=>validate(x.g,x.r,x.l),/rejected/);
});
test('v4 rejects expired windows and a signature from a different grant',()=>{
 assert.throws(()=>validate(grant(),registry(),ledger(),new Date('2026-12-09T18:00:00Z')),/rejected/);
 const altered=grant();const signed=entry(altered);altered.verification.target='other';
 assert.throws(()=>verifyOvernight0800V4({entry:{...signed,grant:altered},ledger:ledger(),registered:registry(),
  signerCommit:signedCommit,publicKey,expectedFingerprint:fingerprint,now}),/rejected/);
});
test('readback never accepts unavailable or spoofed signer source',async()=>{
 const paths=[];
 await assert.rejects(readPublishedOvernight0800V4({registered:registry(),
  fetcher:async(url,opts)=>{paths.push(url);assert.equal(opts.redirect,'manual');
   return {ok:false,status:404};},now}),/rejected/);
 assert(paths.some(u=>u.includes(signedCommit+'/policies/overnight/0800.reissue-1.signed.json')));
 assert(paths.some(u=>u.endsWith('/main/policies/revocations.json')));
});
