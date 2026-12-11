import {createPrivateKey,sign} from 'node:crypto';
import {Buffer} from 'node:buffer';
import {verifyMikeEvidenceReadScope,makeMikeEvidenceReader} from './mike-evidence-read-permissions.mjs';
const id=v=>/^[1-9][0-9]{0,14}$/.test(String(v));
const b64=v=>Buffer.from(JSON.stringify(v)).toString('base64url');
export function makeMikeAuthenticatedEvidence(env,{fetcher=fetch,clock=Date.now}={}){
 const app=env.MIKE_EVIDENCE_GITHUB_APP_ID, installation=env.MIKE_EVIDENCE_GITHUB_INSTALLATION_ID;
 if(!id(app)||!id(installation)||!env.MIKE_EVIDENCE_GITHUB_PRIVATE_KEY||String(app)===String(env.GITHUB_APP_ID)) throw Error('Separate evidence app configuration required');
 const key=createPrivateKey(env.MIKE_EVIDENCE_GITHUB_PRIVATE_KEY);
 async function call(path,token,method='GET',body){
  const r=await fetcher('https://api.github.com'+path,{method,redirect:'error',signal:AbortSignal.timeout(10000),headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','Content-Type':'application/json','User-Agent':'alpha-v2-mike-evidence'},...(body?{body:JSON.stringify(body)}:{})});
  if(!r.ok) throw Error('Evidence identity HTTP '+r.status);
  return r.status===204?null:r.json();
 }
 return makeMikeEvidenceReader(async operation=>{
  const now=clock(),epoch=Math.floor(now/1000);
  const unsigned=b64({alg:'RS256',typ:'JWT'})+'.'+b64({iat:epoch-30,exp:epoch+120,iss:String(app)});
  const jwt=unsigned+'.'+sign('RSA-SHA256',Buffer.from(unsigned),key).toString('base64url');
  const path='/app/installations/'+installation;
  const info=await call(path,jwt);
  if(info.app_id!==Number(app)||info.account?.id!==208182325||info.repository_selection!=='selected'||info.suspended_at) throw Error('Unexpected evidence installation');
  const scope={total_count:1,repositories:[{id:1031468590}]};
  verifyMikeEvidenceReadScope(info.permissions,scope);
  const access=await call(path+'/access_tokens',jwt,'POST',{repository_ids:[1031468590],permissions:{actions:'read',statuses:'read'}});
  if(typeof access.token!=='string'||!access.token) throw Error('Missing evidence token');
  try{
   if(!(Date.parse(access.expires_at)>now&&Date.parse(access.expires_at)<now+3660000)) throw Error('Unexpected evidence token expiry');
   const repositories=await call('/installation/repositories',access.token);
   verifyMikeEvidenceReadScope(access.permissions,repositories);
   return await operation({permissions:access.permissions,repositories,request:(p,m)=>call(p,access.token,m)});
  }finally{await call('/installation/token',access.token,'DELETE');}
 });
}
