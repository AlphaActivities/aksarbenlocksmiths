// General, separate preview contract. This is NOT Mike's restricted standing grant.
// Only a separately signed authorization may let the live runner use this path.
import {createHash,createPublicKey,verify} from 'node:crypto';
import {PERMANENT_SIGNER_FINGERPRINT} from './standing-preview-policy.mjs';

const sha40=/^[a-f0-9]{40}$/;
const sha64=/^[a-f0-9]{64}$/;
const repositoryPattern=/^AlphaActivities\/[A-Za-z0-9_.-]{1,80}$/;
const safeSegment=/^[A-Za-z0-9][A-Za-z0-9_. -]*$/;
const ruleNames=['additionalSpend','productionAllowed','stagingOnlyAfterTests','noLiveCustomerDataWrites','requireAuthenticatedBrowserAcceptance'];
const grantNames=['version','grantId','repository','branch','allowedRoots','allowedFiles','referenceRepositories','allowCreate','allowModify','allowDelete','maxFiles','maxTotalBytes','issuedAt','expiresAt','rules'];
const changeNames=['op','path','content','beforeDigest'];
const digest=x=>createHash('sha256').update(x,'utf8').digest('hex');
const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).sort().join('|')===keys.slice().sort().join('|');

export function safeGeneralPath(path){
 if(typeof path!=='string'||path.length>240||!path||path.startsWith('/')||path.includes('\\')||path.includes('//')||path.includes('\0'))return false;
 const segments=path.split('/');
 if(segments.length>12||segments.some(p=>!safeSegment.test(p)||p==='.'||p==='..'||p.endsWith('.')))return false;
 const lower=path.toLowerCase();
 if(segments.some(p=>['.git','.github','node_modules','.netlify','.wrangler','dist','.cache'].includes(p.toLowerCase())))return false;
 if(segments.some(p=>p.startsWith('.')))return false;
 if(/(^|\/)(?:\.env(?:\..*)?|id_rsa|id_ed25519|secrets?\.json|credentials?\.json|service-account\.json)$/i.test(path))return false;
 return !/(?:^|\/)(?:\.github\/workflows|supabase\/migrations|wrangler\.toml)(?:\/|$)/i.test(lower);
}
export function checkGeneralPreviewGrant(grant,now=new Date()){
 if(!exact(grant,grantNames)||grant.version!==1||!/^general-preview-[a-z0-9-]{4,80}$/.test(grant.grantId??'')||
    !repositoryPattern.test(grant.repository??'')||!/^preview\/[a-z0-9._/-]+$/.test(grant.branch??'')||
    grant.branch.includes('..')||grant.branch.includes('//')||
    !Array.isArray(grant.allowedRoots)||!Array.isArray(grant.allowedFiles)||!Array.isArray(grant.referenceRepositories)||
    !Number.isInteger(grant.maxFiles)||grant.maxFiles<1||grant.maxFiles>128||
    !Number.isInteger(grant.maxTotalBytes)||grant.maxTotalBytes<1||grant.maxTotalBytes>1048576||
    grant.allowDelete!==false||typeof grant.allowCreate!=='boolean'||typeof grant.allowModify!=='boolean'||
    !(grant.allowCreate||grant.allowModify))throw Error('General preview grant identity or scope rejected');
 if(grant.allowedRoots.length+grant.allowedFiles.length<1||grant.allowedRoots.length>20||grant.allowedFiles.length>20||
    grant.allowedRoots.some(r=>typeof r!=='string'||!r.endsWith('/')||!safeGeneralPath(r+'sample.tsx'))||
    grant.allowedFiles.some(p=>!safeGeneralPath(p))||
    new Set([...grant.allowedRoots,...grant.allowedFiles]).size!==grant.allowedRoots.length+grant.allowedFiles.length||
    grant.referenceRepositories.length>8||grant.referenceRepositories.some(r=>!repositoryPattern.test(r)||r===grant.repository)||
    new Set(grant.referenceRepositories).size!==grant.referenceRepositories.length)
  throw Error('General preview grant paths or references rejected');
 if(typeof grant.issuedAt!=='string'||typeof grant.expiresAt!=='string'||!Number.isFinite(Date.parse(grant.issuedAt))||
    !Number.isFinite(Date.parse(grant.expiresAt))||Date.parse(grant.issuedAt)>Number(now)||Date.parse(grant.expiresAt)<=Number(now)||
    Date.parse(grant.expiresAt)-Date.parse(grant.issuedAt)>366*86400000)throw Error('General preview grant inactive');
 const rules=grant.rules;
 if(!exact(rules,ruleNames)||rules.productionAllowed!==false||rules.additionalSpend!==0||
    rules.stagingOnlyAfterTests!==true||rules.noLiveCustomerDataWrites!==true||
    rules.requireAuthenticatedBrowserAcceptance!==true)throw Error('General preview protective rules rejected');
 return true;
}
export function verifyGeneralPreviewAuthorization({entry,publicKey,revocationLedger,now=new Date()}){
 if(!exact(entry,['grant','signature'])||typeof entry.signature!=='string'||!publicKey||
    !revocationLedger||revocationLedger.version!==1||!Array.isArray(revocationLedger.revokedIds)||
    !/^([A-Za-z0-9+/]{4}){21}[A-Za-z0-9+/]{2}==$/.test(entry.signature))
  throw Error('General preview authorization evidence unavailable');
 const key=createPublicKey(publicKey);
 const fingerprint=createHash('sha256').update(key.export({format:'der',type:'spki'})).digest('hex');
 if(fingerprint!==PERMANENT_SIGNER_FINGERPRINT)throw Error('General preview signer fingerprint rejected');
 if(!verify(null,Buffer.from(JSON.stringify(['alpha-v2-general-preview',1,entry.grant])),key,Buffer.from(entry.signature,'base64')))
  throw Error('General preview owner signature rejected');
 if(revocationLedger.revokedIds.includes(entry.grant?.grantId))throw Error('General preview authorization revoked');
 checkGeneralPreviewGrant(entry.grant,now);
 return entry.grant;
}
export function evaluateGeneralPreviewCandidate({grant,repository,branch,base,sourceSha,baseFiles,changes,now=new Date()}){
 checkGeneralPreviewGrant(grant,now);
 if(repository!==grant.repository||branch!==grant.branch||!sha40.test(base??'')||
    base!==sourceSha||!baseFiles||typeof baseFiles!=='object'||Array.isArray(baseFiles)||
    !Array.isArray(changes)||changes.length<1||changes.length>grant.maxFiles)
  throw Error('General preview checkout or task scope rejected');
 const seen=new Set(),files={},created=[],modified=[],manifest=[];
 let total=0;
 for(const change of changes){
  if(!exact(change,changeNames)||!['create','modify'].includes(change.op)||!safeGeneralPath(change.path)||
     !(grant.allowedFiles.includes(change.path)||grant.allowedRoots.some(root=>change.path.startsWith(root)))||
     seen.has(change.path)||typeof change.content!=='string'||!change.content.length||
     /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|sb_secret_[A-Za-z0-9]+/i.test(change.content))
   throw Error('General preview change rejected');
  seen.add(change.path);
  if(!Object.hasOwn(baseFiles,change.path))throw Error('Unverified source existence');
  const prior=baseFiles[change.path];
  if(change.op==='create'){
   if(!grant.allowCreate||prior!==null||change.beforeDigest!==null)throw Error('Unapproved file creation or overwrite');
   created.push(change.path);
  }else{
   if(!grant.allowModify||typeof prior!=='string'||!sha64.test(change.beforeDigest??'')||
      digest(prior)!==change.beforeDigest||prior===change.content)
    throw Error('Unapproved file modification or stale source');
   modified.push(change.path);
  }
  const bytes=new TextEncoder().encode(change.content).length;
  if(bytes>262144)throw Error('General preview file budget exceeded');
  total+=bytes;
  if(total>grant.maxTotalBytes)throw Error('General preview total budget exceeded');
  files[change.path]=change.content;
  manifest.push({op:change.op,path:change.path,afterDigest:digest(change.content),beforeDigest:change.beforeDigest});
 }
 manifest.sort((a,b)=>a.path.localeCompare(b.path));
 return {repository,branch,base,files,created:created.sort(),modified:modified.sort(),totalBytes:total,digest:digest(JSON.stringify({repository,branch,base,manifest}))};
}
// The only live entrypoint: independently verify the separately signed grant first.
export function prepareGeneralPreviewCandidate({entry,publicKey,revocationLedger,...candidate}){
 const grant=verifyGeneralPreviewAuthorization({entry,publicKey,revocationLedger,now:candidate.now});
 return evaluateGeneralPreviewCandidate({...candidate,grant});
}
