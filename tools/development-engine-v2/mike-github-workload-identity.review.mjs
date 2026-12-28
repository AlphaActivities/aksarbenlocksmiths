// Review-only. No network calls, no live provider, credential or deployment.
import {createPublicKey, createHash, verify} from 'node:crypto';
const issuer='https://token.actions.githubusercontent.com';
export const jwksUri=issuer+'/.well-known/jwks';
const sha=b=>createHash('sha256').update(b).digest('hex');
const H=/^[a-f0-9]{64}$/;
const exact=(o,keys)=>o&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const fail=()=>{throw Error('Submission denied')};
function strictJson(s){
 const out=JSON.parse(s);let i=0;
 const ws=()=>{while(/[\x20\t\n\r]/.test(s[i]??'')&&i<s.length)i++};
 function str(){const m=s.slice(i).match(/^"(?:[^"\\\x00-\x1f]|\\["\\/bfnrt]|\\u[0-9a-fA-F]{4})*"/);if(!m)fail();i+=m[0].length;return JSON.parse(m[0]);}
 function val(depth){if(depth>16)fail();ws();
 if(s[i]==='{'){i++;ws();const keys=new Set();if(s[i]==='}'){i++;return}while(true){ws();const k=str();if(keys.has(k))fail();keys.add(k);ws();if(s[i++]!==':')fail();val(depth+1);ws();const c=s[i++];if(c==='}')return;if(c!==',')fail()}}
 if(s[i]==='['){i++;ws();if(s[i]===']'){i++;return}while(true){val(depth+1);ws();const c=s[i++];if(c===']')return;if(c!==',')fail()}}
 if(s[i]==='"'){str();return}
 const m=s.slice(i).match(/^(?:true|false|null|-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?)/);if(!m)fail();i+=m[0].length;
 }
 val(0);ws();if(i!==s.length)fail();return out;
}
const dec=s=>{if(typeof s!=='string'||!/^[A-Za-z0-9_-]+$/.test(s))fail();const b=Buffer.from(s,'base64url');if(b.toString('base64url')!==s)fail();return b};
const json=b=>strictJson(new TextDecoder('utf-8',{fatal:true}).decode(b));
export function keyPin(jwk){return sha(createPublicKey({key:jwk,format:'jwk'}).export({format:'der',type:'spki'}))}
const claimKeys=['iss','aud','sub','repository','repository_id','repository_owner_id','repository_visibility','ref','sha','workflow_ref','workflow_sha','environment','environment_node_id','actor_id','ref_protected','event_name','runner_environment','run_id','run_attempt','check_run_id'];
export function makeVerifier({policy,jwks,sourceUri,now=()=>Math.floor(Date.now()/1000)}){
 // sourceUri is trusted adapter metadata, not caller input. Offline prototype.
 if(sourceUri!==jwksUri||!policy||policy.mode!=='disposable-fixture-only'||!Array.isArray(jwks?.keys)||jwks.keys.length<1||jwks.keys.length>8||!policy.keyPins)fail();
 const expected=Object.freeze({...policy.claims});
 if(Object.values(expected).some(v=>typeof v!=='string'||!v.length||v.length>512)||!['sha','workflow_sha'].every(k=>/^[a-f0-9]{40}$/.test(expected[k])))fail();
 if(!exact(expected,claimKeys)||expected.iss!==issuer||expected.run_attempt!=='1'||expected.event_name!=='workflow_dispatch'||expected.runner_environment!=='github-hosted'||expected.ref_protected!=='true'||!/^\d+$/.test(expected.actor_id)||typeof expected.environment_node_id!=='string'||!expected.environment_node_id||!/^\d+$/.test(expected.repository_id)||!/^\d+$/.test(expected.repository_owner_id)||!/^\d+$/.test(expected.run_id)||!/^\d+$/.test(expected.check_run_id))fail();
 const keys=new Map();
 for(const j of jwks.keys){
 if(typeof j.kid!=='string'||keys.has(j.kid)||j.kty!=='RSA'||j.alg!=='RS256'||j.use!=='sig'||typeof j.n!=='string'||typeof j.e!=='string')fail();
 const k=createPublicKey({key:j,format:'jwk'});
 if(k.asymmetricKeyDetails.modulusLength<2048||policy.keyPins[j.kid]!==keyPin(j))fail();
 keys.set(j.kid,k);
 }
 return token=>{
 try{
 if(typeof token!=='string'||token.length>20000)fail();const p=token.split('.');if(p.length!==3)fail();
 const head=json(dec(p[0]));
 if(!(exact(head,['alg','typ','kid'])||exact(head,['alg','kid']))||head.alg!=='RS256'||(head.typ!==undefined&&head.typ!=='JWT')||!keys.has(head.kid))fail();
 const sig=dec(p[2]);if(!verify('RSA-SHA256',Buffer.from(p[0]+'.'+p[1]),keys.get(head.kid),sig))fail();
 const c=json(dec(p[1])),t=now();if(!c||typeof c!=='object'||Array.isArray(c))fail();
 for(const name of claimKeys)if(c[name]!==expected[name])fail();
 // Direct workflow review only. A reusable job is not silently accepted.
 if(Object.hasOwn(c,'job_workflow_ref')&&c.job_workflow_ref!==expected.workflow_ref)fail();
 if(Object.hasOwn(c,'job_workflow_sha')&&c.job_workflow_sha!==expected.workflow_sha)fail();
 if(Object.hasOwn(c,'job_workflow_ref')!==Object.hasOwn(c,'job_workflow_sha'))fail();
 if(![c.iat,c.nbf,c.exp,t].every(Number.isSafeInteger)||c.iat>t||c.nbf>t||c.nbf<c.iat||c.exp<=t||c.exp<=c.nbf||c.exp-c.iat>300||t-c.iat>300)fail();
 if(typeof c.jti!=='string'||!/^[A-Za-z0-9_-]{16,128}$/.test(c.jti))fail();
 return Object.freeze({jti:c.jti,runId:c.run_id,attempt:c.run_attempt,checkRunId:c.check_run_id});
 }catch{fail()}
 };
}
