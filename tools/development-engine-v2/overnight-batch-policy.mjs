import {MAX_OVERNIGHT_ASSIGNMENTS} from './batch-identity.mjs';
// Development battlefield: pure overnight queue decision policy.
// No credentials, writes, scheduling or execution authority.
export function nextBatchAction({tasks,now,deadline,remainingAttempts=0,remainingBudget=0,authorized=false}){
 if(!Array.isArray(tasks)||tasks.length<1||tasks.length>MAX_OVERNIGHT_ASSIGNMENTS||
 !Number.isFinite(now)||!Number.isFinite(deadline)||
 !Number.isInteger(remainingAttempts)||remainingAttempts<0||
 !Number.isFinite(remainingBudget)||remainingBudget<0)throw Error('Invalid batch checkpoint');
 const states=['queued','running','verified','retryable','blocked'];
 for(let i=0;i<tasks.length;i++){
  const t=tasks[i];
  if(t.position!==i+1||!states.includes(t.status)||
   !Array.isArray(t.dependencies)||t.dependencies.some(d=>!Number.isInteger(d)||d<1||d>=t.position))
   throw Error('Invalid ordered assignment checkpoint');
 }
 if(tasks.every(t=>t.status==='verified'))return {action:'complete'};
 if(!authorized)return {action:'pause',reason:'authorization'};
 if(now>=deadline)return {action:'pause',reason:'window-ended'};
 if(tasks.some(t=>t.status==='running'))return {action:'reconcile',reason:'existing-execution'};
 const t=tasks.find(t=>t.status!=='verified');
 if(t.status==='blocked')return {action:'pause',reason:'blocked',position:t.position};
 if(t.dependencies.some(d=>tasks[d-1].status!=='verified'))return {action:'pause',reason:'dependency'};
 if(remainingAttempts===0||remainingBudget===0)return {action:'pause',reason:'budget'};
 return {action:t.status==='retryable'?'retry':'claim',position:t.position};
}
