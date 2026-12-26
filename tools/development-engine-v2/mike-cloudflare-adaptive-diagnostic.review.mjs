// Review-only, account-wide adaptive analytics diagnostics. Never an admission meter.
// The trusted host supplies an authenticated read-only GraphQL transport and the
// exact configured account ID. No credentials, provider mutations or retries.
const hex=/^[0-9a-f]{32}$/;
const integer=n=>Number.isSafeInteger(n)&&n>=0;
const base=Object.freeze({kind:'mike-cloudflare-adaptive-diagnostic-v1',providerQuotaVerified:false,
 ledgerPublicationAuthorized:false,executionAuthorized:false,activationAuthorized:false,
 automaticRetry:false,completeCoverage:false,conservativeUpperBound:false});
const bad=reason=>Object.freeze({...base,reason,browser:null,workers:null});
const utcDay=t=>new Date(t).toISOString().slice(0,10)+'T00:00:00Z';
export function buildMikeCloudflareDiagnosticQuery(accountId,now) {
 if(!hex.test(accountId??'')||!integer(now)||now>8640000000000000)throw Error('Invalid pinned account/window');
 const start=utcDay(now),end=new Date(now).toISOString();
 return Object.freeze({start,end,query:`query { viewer { accounts(filter:{accountTag:"${accountId}"}) {
  accountTag
  browserRenderingBrowserTimeUsageAdaptiveGroups(limit:1,filter:{datetime_geq:"${start}",datetime_leq:"${end}"}) {
    count sum{totalSessionDurationMs}
    confidence(level:0.99){sum{totalSessionDurationMs{estimate lower upper isValid sampleSize}}}
  }
  workersInvocationsAdaptive(limit:1,filter:{datetime_geq:"${start}",datetime_leq:"${end}"}) {
    sum{requests cpuTimeUs}
    confidence(level:0.99){sum{requests{estimate lower upper isValid sampleSize} cpuTimeUs{estimate lower upper isValid sampleSize}}}
  }
 } } }`});
}
function browser(ary){
 if(!Array.isArray(ary)||ary.length>1)throw Error('Invalid browser aggregate');
 if(!ary.length)return Object.freeze({kind:'missing-not-zero',sessionCount:null,estimatedSessionMs:null,confidence:null});
 const x=ary[0],c=x?.confidence?.sum?.totalSessionDurationMs;
 if(!integer(x?.count)||!integer(x?.sum?.totalSessionDurationMs)||!c||
   ![c.estimate,c.lower,c.upper,c.sampleSize].every(integer)||typeof c.isValid!=='boolean'||c.lower>c.estimate||c.estimate>c.upper)throw Error('Invalid browser confidence');
 return Object.freeze({kind:c.isValid?'adaptive-statistical-estimate':'invalid-statistical-confidence',
  sessionCount:x.count,estimatedSessionMs:x.sum.totalSessionDurationMs,
  confidence:Object.freeze({estimate:c.estimate,lower:c.lower,upper:c.upper,isValid:c.isValid,sampleSize:c.sampleSize}),
  hardUpperBound:null});
}
function worker(ary){
 if(!Array.isArray(ary)||ary.length>1)throw Error('Invalid Workers aggregate');
 if(!ary.length)return Object.freeze({kind:'missing-not-zero',estimatedRequests:null,estimatedCpuUs:null});
 const x=ary[0],s=x?.sum,c=x?.confidence?.sum;
 if(!integer(s?.requests)||!integer(s?.cpuTimeUs))throw Error('Invalid Workers sum');
 const get=v=>{if(!v||![v.estimate,v.lower,v.upper,v.sampleSize].every(integer)||typeof v.isValid!=='boolean'||v.lower>v.estimate||v.estimate>v.upper)throw Error('Invalid Workers confidence');return Object.freeze({estimate:v.estimate,lower:v.lower,upper:v.upper,isValid:v.isValid,sampleSize:v.sampleSize})};
 const requests=get(c?.requests),cpuTimeUs=get(c?.cpuTimeUs);
 return Object.freeze({kind:requests.isValid&&cpuTimeUs.isValid?'adaptive-statistical-estimate':'invalid-statistical-confidence',estimatedRequests:s.requests,estimatedCpuUs:s.cpuTimeUs,confidence:Object.freeze({requests,cpuTimeUs}),hardUpperBound:null});
}
// Construct once in trusted review host, not from request-body config. No raw
// response bodies, authorization tokens, arbitrary endpoints or error strings leave this port.
export function makeMikeCloudflareAdaptiveDiagnostic({pinnedAccountId,readGraphQL,now=Date.now}={}){
 if(!hex.test(pinnedAccountId??'')||typeof readGraphQL!=='function'||typeof now!=='function')throw Error('Trusted diagnostic scope required');
 return async function observe(){
  try{
   const started=now(),q=buildMikeCloudflareDiagnosticQuery(pinnedAccountId,started);
   const r=await readGraphQL(Object.freeze({query:q.query}));
   const ended=now();
   if(!integer(ended)||ended<started||ended-started>60_000||utcDay(ended)!==q.start)return bad('diagnostic response stale or UTC window changed');
   if(r?.errors!==null&&!(Array.isArray(r?.errors)&&r.errors.length===0))return bad('provider GraphQL error or missing response status');
   const accounts=r?.data?.viewer?.accounts;
   if(!Array.isArray(accounts)||accounts.length!==1||accounts[0]?.accountTag!==pinnedAccountId)return bad('exact provider account not established');
   const a=accounts[0],b=browser(a.browserRenderingBrowserTimeUsageAdaptiveGroups),w=worker(a.workersInvocationsAdaptive);
   return Object.freeze({...base,reason:'adaptive estimates lack proven complete current ingestion and deterministic account-wide quota coverage',
    observedAt:ended,window:Object.freeze({start:q.start,end:q.end}),browser:b,workers:w});
  }catch{return bad('diagnostic unavailable or malformed; no automatic retry')}
 };
}
