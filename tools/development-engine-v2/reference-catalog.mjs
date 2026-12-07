import {checkGeneralPreviewGrant,safeGeneralPath} from './general-preview-candidate.mjs';
const repo=/^AlphaActivities\/[A-Za-z0-9_.-]{1,80}$/;
const sha=/^[a-f0-9]{40}$/;
export function validateReferenceCatalog(catalog){
 if(catalog?.version!==1||!Array.isArray(catalog.snapshots)||catalog.snapshots.length<1||
    catalog.snapshots.length>8||catalog.rules?.readOnly!==true||
    catalog.rules?.copyCustomerRecords!==false||catalog.rules?.copyCredentials!==false||
    catalog.rules?.copyPrivateAssets!==false||
    catalog.rules?.requiresSeparateReferenceAuthorization!==true||
    catalog.rules?.requiresSeparateTargetAuthorization!==true)
  throw Error('Architecture catalog safety rules rejected');
 const seen=new Set();
 for(const item of catalog.snapshots){
  if(!repo.test(item.repository??'')||!sha.test(item.commit??'')||seen.has(item.repository)||
     !Array.isArray(item.patterns)||item.patterns.length<1||item.patterns.length>15)
   throw Error('Reference snapshot rejected');
  seen.add(item.repository);
  for(const pattern of item.patterns){
   if(typeof pattern.name!=='string'||pattern.name.length>100||
      !Array.isArray(pattern.files)||pattern.files.length<1||pattern.files.length>8||
      !Array.isArray(pattern.hints)||pattern.hints.length<1||pattern.hints.length>8)
    throw Error('Reference pattern rejected');
   if(pattern.files.some(path=>!safeGeneralPath(path)||!path.startsWith('src/')||
      !/\.(tsx|jsx|css)$/.test(path)||/\/(?:auth|credentials|secrets|settings)\b/i.test(path))||
      pattern.hints.some(h=>typeof h!=='string'||h.length>160||/[<>]/.test(h)))
    throw Error('Reference asset, credential or source path rejected');
  }
 }
 return true;
}
export function selectReferenceArchitecture({catalog,grant,repositories,now=new Date()}){
 validateReferenceCatalog(catalog);
 checkGeneralPreviewGrant(grant,now);
 if(!Array.isArray(repositories)||repositories.length<1||repositories.length>4||
    new Set(repositories).size!==repositories.length||
    repositories.some(name=>!grant.referenceRepositories.includes(name)))
  throw Error('Reference selection not separately authorized');
 const entries=repositories.map(name=>{
  const item=catalog.snapshots.find(x=>x.repository===name);
  if(!item)throw Error('Requested architecture reference not pinned');
  return {repository:item.repository,commit:item.commit,readOnly:true,patterns:item.patterns.map(p=>({name:p.name,files:p.files.slice(),hints:p.hints.slice()}))};
 });
 return {target:grant.repository,previewBranch:grant.branch,references:entries,limits:{sourceReadOnly:true,customerRecordsAllowed:false,credentialsAllowed:false,copyPrivateAssets:false}};
}
