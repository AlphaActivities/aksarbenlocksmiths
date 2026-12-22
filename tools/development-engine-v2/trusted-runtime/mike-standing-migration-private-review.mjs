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
const maxBytes=1_048_576,totalLimit=4_194_304;
export function makeMikeStandingMigrationPrivateReview({env,fetcher=fetch}){
 const token=env?.MIKE_EVIDENCE_GITHUB_READ_TOKEN;
 if(typeof token!=='string'||token.length<20||token.length>1024||/\s/.test(token)||typeof fetcher!=='function')throw Error('Dedicated authenticated GitHub reader unavailable');
 return async function review(...args){
  if(args.length)throw Error('Private migration review accepts no request scope');
  // Quota is per invocation; no cached credentials or provider responses.
  let reads=0,totalBytes=0;
  const fetchAuthenticated=async (url,options)=>{
   if(!allowed(url)||options?.method!=='GET'||options.body!==undefined)throw Error('Private migration GitHub read outside exact approved scope');
   if(++reads>30)throw Error('Private migration review request budget exceeded');
   const response=await fetcher(url,{method:'GET',headers:{Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','Cache-Control':'no-store',Authorization:'Bearer '+token},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
   if(response?.status!==200){await response?.body?.cancel();throw Error('Authenticated GitHub review read rejected');}
   const reader=response.body?.getReader();
   if(!reader)throw Error('GitHub review response stream missing');
   let size=0;const chunks=[];
   try{
    while(true){
     const {done,value}=await reader.read();if(done)break;
     size+=value.byteLength;totalBytes+=value.byteLength;
     if(size>maxBytes||totalBytes>totalLimit)throw Error('GitHub review response budget exceeded');
     chunks.push(Buffer.from(value));
    }
   }finally{try{await reader.cancel();}finally{reader.releaseLock();}}
   const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks,size)));
   return {ok:true,json:async()=>data};
  };
  return makeStandingMikeMigrationAdmission({fetchAuthenticated})();
 };
}
