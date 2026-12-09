import {MAX_OVERNIGHT_ASSIGNMENTS} from '../batch-identity.mjs';
import {createHash,createPublicKey,verify} from 'node:crypto';

// Independent Ed25519 readback for draft overnight v3 grants.
// A signature cannot authorize execution without separately registered,
// exact matching and freshly reviewed private durable receipts.
export const PINNED_OVERNIGHT_SIGNER='5bfdd281d8f1eefb0431ac10db3c0a27ffaaa991bf20853a0e62ecae179865aa';
const SHA40=/^[a-f0-9]{40}$/;
const SHA64=/^[a-f0-9]{64}$/;
const keys=(x,expected)=>x&&typeof x==='object'&&!Array.isArray(x)&&
 Object.keys(x).sort().join('|')===expected.slice().sort().join('|');
const fail=()=>{throw Error('Independent overnight grant or durable authorization rejected')};

export function verifyOvernightV3Grant({
 entry,publicKey,ledger,signerCommit,registered,now=new Date(),
 expectedFingerprint=PINNED_OVERNIGHT_SIGNER
}={}){
 if(!keys(entry,['grant','signature'])||!keys(ledger,['version','revokedIds'])||
  ledger.version!==1||!Array.isArray(ledger.revokedIds)||
  ledger.revokedIds.some(x=>typeof x!=='string')||
  typeof entry.signature!=='string'||entry.signature.length<80||
  !publicKey||!SHA40.test(signerCommit??'')||
  !keys(registered,['batchId','manifestDigest','approvalCommit','registrationVerified',
   'taskCount','firstAssignmentId','sourceCommit','sourceRef','allowedPaths'])||
  registered.registrationVerified!==true||!SHA64.test(registered.manifestDigest??'')||
  registered.approvalCommit!==signerCommit||
  !SHA40.test(registered.sourceCommit??'')||
  registered.sourceRef!=='preview/cloudflare'||
  !Number.isInteger(registered.taskCount)||registered.taskCount<1||
  registered.taskCount>MAX_OVERNIGHT_ASSIGNMENTS||!Number.isInteger(registered.firstAssignmentId)||
  registered.firstAssignmentId<8000||
  !Array.isArray(registered.allowedPaths)||registered.allowedPaths.length<1)
  fail();
 const g=entry.grant;
 if(!keys(g,['version','grantId','repository','client','batchId','allowedPaths',
  'allowedModes','maxTasks','firstAssignmentId','sourceRef','sourceCommit',
  'issuedAt','expiresAt','window','rules'])||
  g.version!==3||g.client!=='mike'||
  g.repository!=='AlphaActivities/aksarbenlocksmiths'||
  !/^0[89]\d{2}$/.test(g.batchId??'')||
  g.grantId!=='mike-overnight-'+g.batchId||
  g.batchId!==registered.batchId||
  g.sourceRef!=='preview/cloudflare'||g.sourceCommit!==registered.sourceCommit||
  !Array.isArray(g.allowedPaths)||g.allowedPaths.length<1||
  new Set(g.allowedPaths).size!==g.allowedPaths.length||
  g.allowedPaths.some(p=>!['src/admin/main.tsx','src/admin/admin.css'].includes(p))||
  registered.allowedPaths.some(p=>!g.allowedPaths.includes(p))||
  !Array.isArray(g.allowedModes)||g.allowedModes.length<1||
  g.allowedModes.some(x=>!['scoped-ai-multi','approved-edits'].includes(x))||
  new Set(g.allowedModes).size!==g.allowedModes.length||
  !Number.isInteger(g.maxTasks)||g.maxTasks<registered.taskCount||g.maxTasks>MAX_OVERNIGHT_ASSIGNMENTS||
  !Number.isInteger(g.firstAssignmentId)||g.firstAssignmentId<8000||
  registered.firstAssignmentId<g.firstAssignmentId||
  registered.firstAssignmentId+registered.taskCount-1>g.firstAssignmentId+g.maxTasks-1||
  !keys(g.rules,['additionalSpend','productionAllowed','noLiveCustomerDataWrites',
   'stagingOnlyAfterTests','stopOnUnverifiedFailure','autonomousExecutionRequired'])||
  g.rules.additionalSpend!==0||g.rules.productionAllowed!==false||
  g.rules.noLiveCustomerDataWrites!==true||
  g.rules.stagingOnlyAfterTests!==true||
  g.rules.stopOnUnverifiedFailure!==true||
  g.rules.autonomousExecutionRequired!==true||
  !keys(g.window,['startsAt','endsAt'])||
  ledger.revokedIds.includes(g.grantId))fail();
 const dates=[g.issuedAt,g.expiresAt,g.window.startsAt,g.window.endsAt];
 if(dates.some(x=>typeof x!=='string'||!Number.isFinite(Date.parse(x))))fail();
 const [issued,expires,start,end]=dates.map(Date.parse),instant=Number(now);
 if(!Number.isFinite(instant)||issued>=expires||expires-issued>72*3600000||
  start<issued||end>expires||end<=start||end-start>16*3600000||
  instant<issued||instant>=expires||instant<start||instant>=end)fail();
 const publicSigningKey=publicKey?.type==='public'?publicKey:createPublicKey(publicKey);
 const fingerprint=createHash('sha256').update(
  publicSigningKey.export({type:'spki',format:'der'})).digest('hex');
 if(fingerprint!==expectedFingerprint||expectedFingerprint.length!==64)fail();
 if(!verify(null,Buffer.from(JSON.stringify(['alpha-v2-overnight',3,g])),
  publicSigningKey,Buffer.from(entry.signature,'base64')))fail();
 return Object.freeze({verified:true,batchId:g.batchId,
  manifestDigest:registered.manifestDigest,revoked:false,
  productionAllowed:false,additionalSpend:0,
  taskCount:registered.taskCount,firstAssignmentId:g.firstAssignmentId,
  expiresAt:expires,
  windowStart:start,windowEnd:end,
  approvedPaths:[...g.allowedPaths]});
}
