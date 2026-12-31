// Inert review seam. No Docker, provider, secrets, network, or real authority.
// Independently signed fixture receipt is not production closure proof.
import {createHash,createPublicKey,verify} from 'node:crypto';
const hex=(x,n=64)=>typeof x==='string'&&x.length===n&&/^[0-9a-f]+$/.test(x);
const id=x=>typeof x==='string'&&/^[1-9][0-9]{0,29}$/.test(x);
const sha=x=>createHash('sha256').update(x).digest('hex');
const need=x=>{if(!x)throw Error('phase closure held')};
const integer=x=>Number.isSafeInteger(x)&&x>=0;
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const keys=(o,k)=>o&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const fields=['phase','runId','checkRunId','runAttempt','planDigest','grantDigest','runNonce','operationDigest','ledgerSlot','releaseDigest','manifestDigest','version','commit','imageDigest','seccompDigest','observerId','controllerId','hostId','bootId'];
const caps=['wallMs','cpuUsec','memoryBytes','pids','scratchBytes'];
const uuid=x=>typeof x==='string'&&/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/.test(x);
const hard={wallMs:60000,cpuUsec:60000000,memoryBytes:805306368,pids:256,scratchBytes:12000000};
const totalHard={wallMs:120000,cpuUsec:120000000,memoryBytes:805306368,pids:256,scratchBytes:12000000};
function validLimit(x,max){need(keys(x,caps)&&caps.every(k=>integer(x[k])&&x[k]>0&&x[k]<=max[k]))}
const observationKeys=['containerId','originalPid','pidStartTicks','cgroupPath','cgroupInode','startedMonoMs','endedMonoMs','preCpuUsec','postCpuUsec','peakMemoryBytes','peakPids','scratchPeakBytes','networkNone','readonlyRoot','privateIpc','privileged','noNewPrivs','capabilitiesEmpty','seccompFilter','nonroot','onlyReviewedReadonlyMount','outerChrootDenied','nestedChrootAllowed','nestedPid','nestedNet','rendererObserved','swapMax','memoryMax','pidsMax','cpuQuota','cpuPeriod','watchdogEnforced','aggregateCpuMonitored','captureExitCode','timedOut','oomKilled','dockerStopped','originalPidAbsent','cgroupState','cgroupPopulated','verifiedStoppedBeforeRemoval','terminalObservedMonoMs'];
const receiptKeys=['kind','binding','observation','captures'];
const captureKeys=['width','height','length','sha256','pixelDigest'];
export function makePhaseClosureReview({mode,run,observerPublicKey,observerSpkiSha256,phaseLimits,totalLimits}){
 need(mode==='disposable-phase-closure-review-only'&&run&&id(run.runId)&&id(run.checkRunId)&&run.runAttempt===1&&hex(run.planDigest)&&hex(run.grantDigest)&&hex(run.runNonce)&&typeof run.observerId==='string'&&run.observerId.length>0&&run.observerId!==run.controllerId&&typeof run.controllerId==='string'&&run.controllerId.length>0);
 const key=createPublicKey(observerPublicKey);need(key.asymmetricKeyType==='ed25519'&&hex(observerSpkiSha256)&&sha(key.export({format:'der',type:'spki'}))===observerSpkiSha256);
 validLimit(phaseLimits,hard);validLimit(totalLimits,totalHard);
 const state={before:null,after:null,failed:false};const configured=Object.freeze({...run});const seen=new Set();
 const phaseMax=Object.freeze({...phaseLimits}),totalMax=Object.freeze({...totalLimits});
 return async ({expected,receipt,files})=>{
  try{
   need(!state.failed&&keys(expected,fields)&&['before','after'].includes(expected.phase)&&!state[expected.phase]&&(expected.phase==='before'||state.before));
   const e=Object.freeze({...expected});
   for(const k of ['runId','checkRunId','runAttempt','planDigest','grantDigest','runNonce','observerId','controllerId'])need(e[k]===configured[k]);
   need(e.observerId!==e.controllerId&&id(e.runId)&&integer(e.ledgerSlot)&&e.ledgerSlot>0&&hex(e.operationDigest)&&hex(e.releaseDigest)&&hex(e.manifestDigest)&&uuid(e.version)&&hex(e.commit,40)&&hex(e.imageDigest)&&hex(e.seccompDigest)&&typeof e.hostId==='string'&&e.hostId.length>0&&uuid(e.bootId));
   need(keys(receipt,['payload','signature'])&&typeof receipt.payload==='string'&&receipt.payload.length<=24000&&typeof receipt.signature==='string'&&/^[A-Za-z0-9+/]{86}==$/.test(receipt.signature));
   const raw=Buffer.from(receipt.payload);const sig=Buffer.from(receipt.signature,'base64');need(sig.length===64&&sig.toString('base64')===receipt.signature&&verify(null,raw,key,sig));
   const r=JSON.parse(receipt.payload);need(JSON.stringify(r)===receipt.payload&&keys(r,receiptKeys)&&r.kind==='phase-host-closure-fixture-v1'&&keys(r.binding,fields)&&fields.every(k=>r.binding[k]===e[k]));
   const o=r.observation;need(keys(o,observationKeys)&&hex(o.containerId)&&!seen.has(o.containerId)&&integer(o.originalPid)&&o.originalPid>1&&id(o.pidStartTicks)&&typeof o.cgroupPath==='string'&&/^\/(?:[A-Za-z0-9_.-]+\/)*[A-Za-z0-9_.-]+$/.test(o.cgroupPath)&&!o.cgroupPath.split('/').some(x=>x==='.'||x==='..')&&id(o.cgroupInode));
   const nums=['startedMonoMs','endedMonoMs','preCpuUsec','postCpuUsec','peakMemoryBytes','peakPids','scratchPeakBytes','memoryMax','pidsMax','cpuQuota','cpuPeriod','terminalObservedMonoMs'];need(nums.every(k=>integer(o[k])));
   const trueFlags=['networkNone','readonlyRoot','privateIpc','noNewPrivs','capabilitiesEmpty','seccompFilter','nonroot','onlyReviewedReadonlyMount','outerChrootDenied','nestedChrootAllowed','nestedPid','nestedNet','rendererObserved','watchdogEnforced','aggregateCpuMonitored','dockerStopped','originalPidAbsent','verifiedStoppedBeforeRemoval'];
   need(trueFlags.every(k=>o[k]===true)&&o.privileged===false&&o.swapMax===0&&o.captureExitCode===0&&o.timedOut===false&&o.oomKilled===false);
   need(o.memoryMax===phaseMax.memoryBytes&&o.pidsMax===phaseMax.pids&&o.cpuPeriod>0&&o.cpuQuota>0&&o.cpuQuota<=o.cpuPeriod);
   need((o.cgroupState==='present'&&o.cgroupPopulated===0)||(o.cgroupState==='absent'&&o.cgroupPopulated===null));
   const wall=o.terminalObservedMonoMs-o.startedMonoMs,cpu=o.postCpuUsec-o.preCpuUsec;
   need(o.endedMonoMs>o.startedMonoMs&&o.terminalObservedMonoMs>=o.endedMonoMs&&wall>0&&cpu>0&&wall<=phaseMax.wallMs&&cpu<=phaseMax.cpuUsec&&o.peakMemoryBytes>0&&o.peakMemoryBytes<=phaseMax.memoryBytes&&o.peakPids>0&&o.peakPids<=phaseMax.pids&&o.scratchPeakBytes<=phaseMax.scratchBytes);
   const previous=state.before;
   if(previous)need(e.hostId===previous.hostId&&e.bootId===previous.bootId&&o.containerId!==previous.containerId&&o.cgroupInode!==previous.cgroupInode&&o.startedMonoMs>=previous.terminal&&e.ledgerSlot>previous.ledgerSlot&&e.operationDigest!==previous.operationDigest&&e.version!==previous.version&&e.commit!==previous.commit);
   need(wall+(previous?.wall??0)<=totalMax.wallMs&&cpu+(previous?.cpu??0)<=totalMax.cpuUsec&&Math.max(o.peakMemoryBytes,previous?.memory??0)<=totalMax.memoryBytes&&Math.max(o.peakPids,previous?.pids??0)<=totalMax.pids&&o.scratchPeakBytes+(previous?.scratch??0)<=totalMax.scratchBytes);
   need(Array.isArray(r.captures)&&r.captures.length===3&&Array.isArray(files)&&files.length===3);
   const captures=r.captures.map((c,i)=>{need(keys(c,captureKeys)&&c.width===[390,820,1440][i]&&c.height===1000&&integer(c.length)&&c.length>=57&&c.length<=700000&&hex(c.sha256)&&hex(c.pixelDigest));const f=files[i];need(f?.width===c.width&&f.height===c.height&&f.bytes instanceof Uint8Array&&f.bytes.byteLength===c.length&&sha(f.bytes)===c.sha256&&f.pixelDigest===c.pixelDigest);return Object.freeze({...c,byteLength:c.length})});
   need(captures.reduce((n,c)=>n+c.length,0)<=Math.min(2100000,phaseMax.scratchBytes));
   seen.add(o.containerId);
   state[e.phase]=Object.freeze({hostId:e.hostId,bootId:e.bootId,containerId:o.containerId,cgroupInode:o.cgroupInode,terminal:o.terminalObservedMonoMs,ledgerSlot:e.ledgerSlot,operationDigest:e.operationDigest,version:e.version,commit:e.commit,wall,cpu,memory:o.peakMemoryBytes,pids:o.peakPids,scratch:o.scratchPeakBytes});
   return Object.freeze({verified:true,closed:true,reviewOnly:true,executionAuthorized:false,proofDigest:sha(raw),...e,captures:Object.freeze(captures)});
  }catch{state.failed=true;return Object.freeze({verified:false,closed:false,reviewOnly:true,executionAuthorized:false,hold:true,retry:false})}
 };
}
