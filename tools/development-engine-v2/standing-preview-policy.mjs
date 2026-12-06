import {createHash,createPublicKey,verify} from 'node:crypto';
import {validateMultiPlan} from './approved-ai-multi.mjs';
import {validateIntake} from './dynamic-intake.mjs';

// A standing grant is NOT an approval unless the protected signer has signed it.
// The runtime must source the grant and revocation ledger from the independent
// control plane, never from a submitted assignment.
export const PERMANENT_SIGNER_FINGERPRINT='5bfdd281d8f1eefb0431ac10db3c0a27ffaaa991bf20853a0e62ecae179865aa';
const expectedPaths=['src/admin/Entrance.tsx','src/admin/admin.css'];
const grantKeys=['allowedModes','allowedPaths','client','expiresAt','grantId','issuedAt','maxTasks','repository','rules','version'];
const ruleKeys=['additionalSpend','autonomousExecutionRequired','noLiveCustomerDataWrites','productionAllowed','stagingOnlyAfterTests','stopOnUnverifiedFailure'];
function exactKeys(o,keys){return !!o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===keys.slice().sort().join(',');}
function validTime(s){return typeof s==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(s)&&Number.isFinite(Date.parse(s));}
export function checkStandingGrant(grant,now=new Date()){
 if(!exactKeys(grant,grantKeys)||grant.version!==1||grant.grantId!=='mike-private-preview-v1'||grant.repository!=='AlphaActivities/aksarbenlocksmiths'||grant.client!=='mike')throw Error('Standing grant identity rejected');
 if(!Array.isArray(grant.allowedPaths)||JSON.stringify(grant.allowedPaths)!==JSON.stringify(expectedPaths)||JSON.stringify(grant.allowedModes)!==JSON.stringify(['scoped-ai-multi','approved-edits'])||!Number.isInteger(grant.maxTasks)||grant.maxTasks<1||grant.maxTasks>3)throw Error('Standing grant scope rejected');
 if(!validTime(grant.issuedAt)||!validTime(grant.expiresAt)||Date.parse(grant.issuedAt)>=Date.parse(grant.expiresAt)||Number(now)<Date.parse(grant.issuedAt)||Number(now)>=Date.parse(grant.expiresAt))throw Error('Standing grant inactive');
 const rules=grant.rules;
 if(!exactKeys(rules,ruleKeys)||rules.additionalSpend!==0||rules.productionAllowed!==false||rules.stagingOnlyAfterTests!==true||rules.stopOnUnverifiedFailure!==true||rules.noLiveCustomerDataWrites!==true||rules.autonomousExecutionRequired!==true)throw Error('Standing grant rules rejected');
 return true;
}
export function checkStandingAssignment(grant,manifest,now=new Date()){
 checkStandingGrant(grant,now);
 if(manifest?.batchId==null||manifest.client!=='mike'||manifest.tasks?.length>grant.maxTasks||manifest.tasks?.length<1)throw Error('Standing assignment scope rejected');
 validateIntake(manifest,manifest);
 if(!exactKeys(manifest.policy,Object.keys(grant.rules))||JSON.stringify(Object.fromEntries(Object.keys(manifest.policy).sort().map(k=>[k,manifest.policy[k]])))!==JSON.stringify(Object.fromEntries(Object.keys(grant.rules).sort().map(k=>[k,grant.rules[k]]))))throw Error('Standing policy mismatch');
 let total=0;
 for(const task of manifest.tasks){
  const e=task.execution;
  if(!grant.allowedModes.includes(e?.mode))throw Error('Standing execution mode rejected');
  let paths;
  if(e.mode==='scoped-ai-multi'){
   validateMultiPlan(e);
   paths=e.targets.map(x=>x.path);
   total+=e.targets.reduce((s,x)=>s+x.maxReplacementChars,0);
  } else {
   if(!/^[a-f0-9]{40}$/.test(e.base??'')||!Array.isArray(e.edits)||e.edits.length<1||e.edits.length>4)throw Error('Standing patch rejected');
   paths=e.edits.map(x=>x.path);
   for(const edit of e.edits){
    if(!edit.before||!edit.after||edit.before===edit.after||typeof edit.before!=='string'||typeof edit.after!=='string'||edit.after.length>4000)throw Error('Standing edit rejected');
    total+=edit.before.length+edit.after.length;
   }
  }
  if(paths.some(path=>!grant.allowedPaths.includes(path))||new Set(paths).size!==paths.length)throw Error('Standing file scope rejected');
 }
 if(total>12000)throw Error('Standing scope size exceeded');
 return true;
}
export function verifyStandingAuthorization({entry,publicKey,revocationLedger,manifest,now=new Date(),expectedFingerprint=PERMANENT_SIGNER_FINGERPRINT}){
 if(!exactKeys(entry,['grant','signature'])||typeof entry.signature!=='string'||!entry.signature||!publicKey||!revocationLedger||revocationLedger.version!==1||!Array.isArray(revocationLedger.revokedIds))throw Error('Standing authorization evidence missing');
 const key=createPublicKey(publicKey);
 const fingerprint=createHash('sha256').update(key.export({type:'spki',format:'der'})).digest('hex');
 if(fingerprint!==expectedFingerprint||!/^([A-Za-z0-9+/]{4}){21}[A-Za-z0-9+/]{2}==$/.test(entry.signature))throw Error('Standing signing key or signature rejected');
 if(!verify(null,Buffer.from(JSON.stringify(['alpha-v2-standing-preview',1,entry.grant]),'utf8'),key,Buffer.from(entry.signature,'base64')))throw Error('Standing signature verification failed');
 if(revocationLedger.revokedIds.includes(entry.grant?.grantId))throw Error('Standing grant revoked');
 checkStandingAssignment(entry.grant,manifest,now);
 return {authorized:true,grantId:entry.grant.grantId,batchId:manifest.batchId,productionAllowed:false};
}
