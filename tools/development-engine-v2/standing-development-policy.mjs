import {createHash,createPublicKey,verify} from 'node:crypto';
import {requireBatch002ReleaseReady} from './batch002-release-gate.mjs';

const GRANT_ID='mike-private-visual-v2';
const REPO='AlphaActivities/aksarbenlocksmiths';
const PATHS=['src/admin/main.tsx','src/admin/admin.css'];
const MODES=['scoped-ai-multi','approved-edits'];
const RULES={
 additionalSpend:0,productionAllowed:false,noLiveCustomerDataWrites:true,
 stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,autonomousExecutionRequired:true
};
export const EXPECTED_SIGNER_FINGERPRINT='5bfdd281d8f1eefb0431ac10db3c0a27ffaaa991bf20853a0e62ecae179865aa';
const keys=(x,want)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&
 Object.keys(x).sort().join(',')===want.slice().sort().join(',');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function checkDevelopmentGrant(g,now=new Date()){
 if(!keys(g,['version','grantId','repository','client','batchId','allowedPaths','allowedModes','maxTasks','issuedAt','expiresAt','rules'])||
  g.version!==2||g.grantId!==GRANT_ID||g.repository!==REPO||g.client!=='mike'||
  g.batchId!=='002'||!same(g.allowedPaths,PATHS)||!same(g.allowedModes,MODES)||
  g.maxTasks!==300||!keys(g.rules,Object.keys(RULES)))throw Error('Development standing grant identity or scope rejected');
 for(const [k,v] of Object.entries(RULES))if(g.rules[k]!==v)throw Error('Development standing grant safety rejected');
 const start=Date.parse(g.issuedAt),end=Date.parse(g.expiresAt);
 if(!Number.isFinite(start)||!Number.isFinite(end)||start>=end||Number(now)<start||Number(now)>=end)
  throw Error('Development standing grant expired or not yet effective');
 return true;
}
export function checkDevelopmentAssignment(g,m,now=new Date()){
 checkDevelopmentGrant(g,now);
 if(m?.client!==g.client||m.batchId!==g.batchId||
  m.tasks?.length<1||m.tasks?.length>g.maxTasks||!keys(m.policy,Object.keys(RULES)))
  throw Error('Development assignment outside standing grant');
 for(const [k,v] of Object.entries(RULES))if(m.policy[k]!==v)throw Error('Standing policy mismatch');
 requireBatch002ReleaseReady(m,m);
 let budget=0;
 for(const task of m.tasks){
  const e=task.execution;
  if(!MODES.includes(e?.mode))throw Error('Development plan mode not delegated');
  const changes=e.mode==='scoped-ai-multi'?e.targets:e.edits;
  if(!Array.isArray(changes)||changes.length<1||changes.length>2)
   throw Error('Standing assignment edits too large');
  for(const item of changes){
   if(!PATHS.includes(item.path))throw Error('Development grant file scope rejected');
   budget+=e.mode==='scoped-ai-multi'?item.maxReplacementChars:
    item.before.length+item.after.length;
  }
 }
 if(budget>600000)throw Error('Development grant total budget exceeded');
 return true;
}
export function verifyStandingDevelopmentAuthorization({entry,publicKey,ledger,manifest,now=new Date(),expectedFingerprint=EXPECTED_SIGNER_FINGERPRINT}){
 if(!keys(entry,['grant','signature'])||!entry.signature||!publicKey||
  !keys(ledger,['version','revokedIds'])||ledger.version!==1||!Array.isArray(ledger.revokedIds))
  throw Error('Independent standing authorization is missing');
 const key=publicKey?.type==='public'?publicKey:createPublicKey(publicKey);
 const fingerprint=createHash('sha256').update(key.export({type:'spki',format:'der'})).digest('hex');
 if(fingerprint!==expectedFingerprint)throw Error('Unknown independent signing authority');
 if(!verify(null,Buffer.from(JSON.stringify(['alpha-v2-standing-development',2,entry.grant])),key,
    Buffer.from(entry.signature,'base64')))throw Error('Independent standing signature mismatch');
 if(ledger.revokedIds.includes(entry.grant.grantId))throw Error('Independent grant revoked');
 checkDevelopmentAssignment(entry.grant,manifest,now);
 return Object.freeze({authorized:true,batchId:manifest.batchId,grantId:GRANT_ID,
  taskCount:manifest.tasks.length,productionAllowed:false});
}
