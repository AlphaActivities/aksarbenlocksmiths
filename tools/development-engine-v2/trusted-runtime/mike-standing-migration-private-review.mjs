// Dormant private review adapter. Not registered as a route or Workflow.
// Uses only the existing dedicated GitHub read binding. No grants, SQL,
// storage writes, browser launch, or execution entry point are exposed.
import {makeStandingMikeMigrationAdmission,standingMigrationReview as pin} from '../mike-standing-migration-admission.review.mjs';

const origin='https://api.github.com';
const signer='/repos/AlphaActivities/alpha-v2-independent-signer';
const engine='/repos/AlphaActivities/aksarbenlocksmiths';
const runIds=new Set([50709069505,50709069546,50709069503,50709069534,50709069620,50709069547,50709069529,50709065015,50709065029].map(String));
const signerRun='51097993758';
function allowed(url){
 if(typeof url!=='string'||!url.startsWith(origin+'/'))return false;
 let u;try{u=new URL(url);}catch{return false;}
 if(u.origin!==origin||u.username||u.password||u.hash||u.href!==url)return false;
 if(u.pathname===signer+'/git/ref/heads/main')return u.search==='';
 for(const p of ['policies/mike-owner-policy-v2.signed.json','policies/revocations.json']){
  if(u.pathname===signer+'/contents/'+p)return /^\?ref=[a-f0-9]{40}$/.test(u.search);
 }
 for(const p of pin.paths)if(u.pathname===engine+'/contents/'+p)return u.search==='?ref='+pin.reviewedCommit;
 const prefix=engine+'/actions/runs/';
 if(u.pathname.startsWith(prefix)){
  const rest=u.pathname.slice(prefix.length).split('/');
  if(!runIds.has(rest[0]))return false;
  return (rest.length===1&&u.search==='')||(rest.slice(1).join('/')==='attempts/1/jobs'&&u.search==='?per_page=100');
 }
 const signing=signer+'/actions/runs/'+signerRun;
 return (u.pathname===signing&&u.search==='')||
  (u.pathname===signing+'/attempts/1/jobs'&&u.search==='?per_page=100')||
  (u.pathname===signing+'/approvals'&&u.search==='');
}
// Expose only centrally defined stage and failure codes, never provider
// exception text, raw URLs, response bodies, headers, or credential values.
const readStages=new Set(['reader-config','migration-bundle','signer-head','signer-policy','signer-revocations','signer-run','signer-jobs','signer-approvals','engine-run','engine-jobs','scope','admission']);
const failureCodes=new Set(['credential-unavailable','scope-denied','request-budget','transport','unauthorized','forbidden','not-found','rate-limited','unexpected-status','missing-stream','response-budget','invalid-response','verification-failed']);
class StandingReadFailure extends Error {
 constructor(stage,code,message){
  super(message);
  this.stage=stage;this.code=code;
 }
}
function readFailure(stage,code,message){return new StandingReadFailure(stage,code,message);}
export function safeStandingReadFailure(error){
 if(error instanceof StandingReadFailure&&readStages.has(error.stage)&&failureCodes.has(error.code)){
  return error.stage+'/'+error.code;
 }
 return 'admission/verification-failed';
}
function stageFor(url){
 const p=new URL(url).pathname;
 if(p.startsWith(engine+'/contents/'))return 'migration-bundle';
 if(p===signer+'/git/ref/heads/main')return 'signer-head';
 if(p.endsWith('/policies/mike-owner-policy-v2.signed.json'))return 'signer-policy';
 if(p.endsWith('/policies/revocations.json'))return 'signer-revocations';
 if(p===signer+'/actions/runs/'+signerRun+'/approvals')return 'signer-approvals';
 if(p.startsWith(signer+'/actions/runs/'))return p.endsWith('/jobs')?'signer-jobs':'signer-run';
 if(p.startsWith(engine+'/actions/runs/'))return p.endsWith('/jobs')?'engine-jobs':'engine-run';
 return 'scope';
}
function statusCode(response){
 const status=response?.status;
 if(status===403&&response.headers?.get('x-ratelimit-remaining')==='0')return 'rate-limited';
 switch(status){case 401:return 'unauthorized';case 403:return 'forbidden';case 404:return 'not-found';case 429:return 'rate-limited';default:return 'unexpected-status';}
}
const maxBytes=1_048_576,totalLimit=4_194_304;
export function makeMikeStandingMigrationPrivateReview({env,fetcher=fetch}){
 const token=env?.MIKE_EVIDENCE_GITHUB_READ_TOKEN;
 if(typeof token!=='string'||token.length<20||token.length>1024||/\s/.test(token)||typeof fetcher!=='function')throw readFailure('reader-config','credential-unavailable','Dedicated authenticated GitHub reader unavailable');
 return async function review(...args){
  if(args.length)throw Error('Private migration review accepts no request scope');
  // Quota is per invocation; no cached credentials or provider responses.
  let reads=0,totalBytes=0;
  const fetchAuthenticated=async (url,options)=>{
   if(!allowed(url)||options?.method!=='GET'||options.body!==undefined)throw readFailure('scope','scope-denied','Private migration GitHub read outside exact approved scope');
   const stage=stageFor(url);
   if(++reads>30)throw readFailure(stage,'request-budget','Private migration review request budget exceeded');
   let response;try{response=await fetcher(url,{method:'GET',headers:{Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','Cache-Control':'no-store','User-Agent':'alpha-v2-trusted-runner-standing-review',Authorization:'Bearer '+token},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});}catch{throw readFailure(stage,'transport','Authenticated GitHub review transport failed');}
   if(response?.status!==200){try{await response?.body?.cancel();}catch{}throw readFailure(stage,statusCode(response),'Authenticated GitHub review read rejected');}
   const reader=response.body?.getReader();
   if(!reader)throw readFailure(stage,'missing-stream','GitHub review response stream missing');
   let size=0;const chunks=[];
   try{
    while(true){
     const {done,value}=await reader.read();if(done)break;
     size+=value.byteLength;totalBytes+=value.byteLength;
     if(size>maxBytes||totalBytes>totalLimit)throw readFailure(stage,'response-budget','GitHub review response budget exceeded');
     chunks.push(Buffer.from(value));
    }
   }catch(e){if(e instanceof StandingReadFailure)throw e;throw readFailure(stage,'transport','GitHub review response stream failed');}
   finally{try{await reader.cancel();}catch{}finally{reader.releaseLock();}}
   let data;try{data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks,size)));}catch{throw readFailure(stage,'invalid-response','GitHub review response invalid');}
   return {ok:true,json:async()=>data};
  };
  return makeStandingMikeMigrationAdmission({fetchAuthenticated})();
 };
}

