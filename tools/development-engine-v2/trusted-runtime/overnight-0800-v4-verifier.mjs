import {createHash,createPublicKey,verify} from 'node:crypto';

const FP='5bfdd281d8f1eefb0431ac10db3c0a27ffaaa991bf20853a0e62ecae179865aa';
const PEM=['-----BEGIN PUBLIC KEY-----',
 'MCowBQYDK2VwAyEAXVmmPdq2M4jvCSwxrlRSImH8oFbZKh8sgRoO7Fvp8XE=',
 '-----END PUBLIC KEY-----',''].join('\n');
const signer='AlphaActivities/alpha-v2-independent-signer';
const PIN_SOURCE='94ec26a7f0536afd42c9a94df73162225de783b5';
const PIN_VERSION='85c2897e-33e2-40ca-900c-b820b4cdaa9c';
const PIN_DIGEST='78851cb53b64ae7093ffbac11a244028621caea358011f0b9e5f22992485e5b9';
const SHA40=/^[a-f0-9]{40}$/,SHA64=/^[a-f0-9]{64}$/;
const keys=(o,a)=>o&&typeof o==='object'&&!Array.isArray(o)&&
 Object.keys(o).sort().join('|')===a.slice().sort().join('|');
const fail=()=>{throw Error('Protected overnight reauthorization v4 rejected')};

export function verifyOvernight0800V4({entry,ledger,registered,signerCommit,
 now=new Date(),publicKey=PEM,expectedFingerprint=FP}={}) {
 if(!keys(entry,['grant','signature'])||typeof entry.signature!=='string'||
  !keys(ledger,['version','revokedIds'])||ledger.version!==1||
  !Array.isArray(ledger.revokedIds)||ledger.revokedIds.some(x=>typeof x!=='string')||
  !SHA40.test(signerCommit??'')||
  !keys(registered,['batchId','manifestDigest','approvalCommit','registrationVerified',
   'taskCount','firstAssignmentId','sourceCommit','sourceRef','allowedPaths',
   'verificationMethod','sourceWorkerVersion'])||
  registered.batchId!=='0800'||!SHA64.test(registered.manifestDigest??'')||
  registered.manifestDigest!==PIN_DIGEST||
  registered.approvalCommit!==signerCommit||registered.registrationVerified!==true||
  registered.taskCount!==1||registered.firstAssignmentId!==8018||
  registered.sourceRef!=='preview/cloudflare'||registered.sourceCommit!==PIN_SOURCE||
  registered.verificationMethod!=='private-worker-service-assets-v1'||
  registered.sourceWorkerVersion!==PIN_VERSION||
  !Array.isArray(registered.allowedPaths)||registered.allowedPaths.length!==1||
  registered.allowedPaths[0]!=='src/admin/admin.css')fail();
 const g=entry.grant;
 if(!keys(g,['version','grantId','reapprovalOf','repository','client','batchId',
  'allowedPaths','allowedModes','maxTasks','firstAssignmentId','sourceRef',
  'sourceCommit','manifestDigest','issuedAt','expiresAt','window','verification','rules'])||
  g.version!==4||g.grantId!=='mike-overnight-0800-reissue-1'||
  g.reapprovalOf!=='mike-overnight-0800'||
  g.repository!=='AlphaActivities/aksarbenlocksmiths'||g.client!=='mike'||
  g.batchId!=='0800'||g.sourceCommit!==PIN_SOURCE||
  g.manifestDigest!==PIN_DIGEST||g.manifestDigest!==registered.manifestDigest||
  g.sourceRef!=='preview/cloudflare'||g.maxTasks!==1||g.firstAssignmentId!==8018||
  !Array.isArray(g.allowedPaths)||g.allowedPaths.length!==1||
  g.allowedPaths[0]!=='src/admin/admin.css'||
  !Array.isArray(g.allowedModes)||g.allowedModes.length!==1||
  g.allowedModes[0]!=='approved-edits'||ledger.revokedIds.includes(g.grantId)||
  !keys(g.verification,['method','target','entrypoint','dataMode','evidenceKind','sourceWorkerVersion'])||
  g.verification.method!==registered.verificationMethod||
  g.verification.sourceWorkerVersion!==registered.sourceWorkerVersion||
  g.verification.target!=='aksarben-admin-review'||
  g.verification.entrypoint!=='PrivateVisualAssets'||
  g.verification.dataMode!=='synthetic-queue'||
  g.verification.evidenceKind!=='alpha-v2-service-bound-staging-visual'||
  !keys(g.rules,['additionalSpend','productionAllowed','noLiveCustomerDataWrites',
   'stagingOnlyAfterTests','stopOnUnverifiedFailure','autonomousExecutionRequired'])||
  g.rules.additionalSpend!==0||g.rules.productionAllowed!==false||
  g.rules.noLiveCustomerDataWrites!==true||g.rules.stagingOnlyAfterTests!==true||
  g.rules.stopOnUnverifiedFailure!==true||g.rules.autonomousExecutionRequired!==true||
  !keys(g.window,['startsAt','endsAt']))fail();
 const timestamps=[g.issuedAt,g.expiresAt,g.window.startsAt,g.window.endsAt];
 if(timestamps.some(x=>typeof x!=='string'||!Number.isFinite(Date.parse(x))))fail();
 const [issued,expires,start,end]=timestamps.map(Date.parse),clock=Number(now);
 if(!Number.isFinite(clock)||expires<=issued||expires-issued>72*3600000||
  start<issued||end>expires||end<=start||end-start>16*3600000||
  clock<issued||clock>=expires||clock<start||clock>=end)fail();
 const pub=publicKey?.type==='public'?publicKey:createPublicKey(publicKey);
 if(createHash('sha256').update(pub.export({type:'spki',format:'der'})).digest('hex')!==expectedFingerprint||
  expectedFingerprint.length!==64||
  !verify(null,Buffer.from(JSON.stringify(['alpha-v2-overnight',4,g])),
   pub,Buffer.from(entry.signature,'base64')))fail();
 return Object.freeze({verified:true,batchId:'0800',assignmentId:'8018',
  signerCommit,manifestDigest:registered.manifestDigest,sourceCommit:PIN_SOURCE,
  sourceWorkerVersion:PIN_VERSION,verificationMethod:g.verification.method,
  evidenceKind:g.verification.evidenceKind,
  windowStart:start,windowEnd:end,expiresAt:expires,
  productionAllowed:false,additionalSpend:0});
}

const readJson=async(url,fetcher)=>{
 const response=await fetcher(url,{method:'GET',redirect:'manual',cache:'no-store'});
 if(response?.ok!==true||response.status!==200)fail();
 const body=await response.text();
 if(typeof body!=='string'||body.length>10000)fail();
 try{return JSON.parse(body)}catch{fail()}
};
// A caller can only select a published signer commit supplied by its separately
// reviewed, restricted database registration. No public URL or arbitrary ref.
export async function readPublishedOvernight0800V4({registered,fetcher=fetch,
 now=new Date()}={}) {
 if(!registered||!SHA40.test(registered.approvalCommit??'')||
  typeof fetcher!=='function')fail();
 const base='https://raw.githubusercontent.com/'+signer+'/';
 const [entry,ledger]=await Promise.all([
  readJson(base+registered.approvalCommit+'/policies/overnight/0800.reissue-1.signed.json',fetcher),
  readJson(base+'main/policies/revocations.json',fetcher)
 ]);
 return verifyOvernight0800V4({entry,ledger,registered,
  signerCommit:registered.approvalCommit,now});
}
