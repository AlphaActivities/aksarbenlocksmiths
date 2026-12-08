// Fail closed retry classification for future private automation.
// Do not use an AI model to relabel failures or expand delegated permission.
const recoverable=new Set(['network-timeout','temporary-github-rate-limit','temporary-cloudflare-unavailable']);
const terminal=new Set(['signature-rejected','grant-revoked','authorization-missing',
 'production-write-attempt','insufficient-budget','source-drift','unsafe-candidate',
 'browser-acceptance-failed','database-receipt-mismatch','unknown']);
export function classifyOvernightFailure({code,attempts,now,windowEnd,maxAttempts=3}){
 if(typeof code!=='string'||(!recoverable.has(code)&&!terminal.has(code))||
 !Number.isInteger(attempts)||attempts<1||attempts>maxAttempts||
 !Number.isInteger(maxAttempts)||maxAttempts<1||maxAttempts>3||
 !Number.isFinite(now)||!Number.isFinite(windowEnd)||now>=windowEnd)
  return {action:'block',reason:'unverified-or-invalid-failure'};
 if(terminal.has(code))return {action:'block',reason:code};
 if(attempts>=maxAttempts)return {action:'block',reason:'retry-limit'};
 // Delays are represented as durable instants. No sleeping, timers or
 // automatic workflow restarts occur within this policy function.
 const delayMs=Math.min(30*60*1000,(2**(attempts-1))*60*1000);
 const retryAfter=now+delayMs;
 if(retryAfter>=windowEnd)return {action:'block',reason:'outside-overnight-window'};
 return {action:'retry-later',code,retryAfter};
}
