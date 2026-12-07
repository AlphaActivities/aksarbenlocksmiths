// Isolated proposal adapter, no staging writes or registrations.
import {verifyGeneralPreviewAuthorization,evaluateGeneralPreviewCandidate} from './general-preview-candidate.mjs';
import {assertClientCandidateScope} from './client-preview-contract.mjs';
import {selectReferenceArchitecture} from './reference-catalog.mjs';
const MODEL='@cf/qwen/qwen2.5-coder-32b-instruct';
function exactKeys(o,keys){
 return !!o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join('|')===keys.slice().sort().join('|');
}
export function parseGeneralAIResponse(value){
 const raw=typeof value?.response==='string'?value.response:JSON.stringify(value?.response);
 if(!raw||raw.length>180000)throw Error('Unbounded model output');
 const result=JSON.parse(raw);
 if(!exactKeys(result,['changes'])||!Array.isArray(result.changes))throw Error('Model must return explicit changes only');
 return result.changes;
}
export async function proposeFromVerifiedGeneralGrant({ai,freePlanConfirmed,grant,targets,catalog,clientId,repository,branch,base,sourceSha,baseFiles,objective,acceptance,referenceRepositories=[],now=new Date()}){
 if(freePlanConfirmed!==true||typeof ai?.run!=='function')throw Error('Confirmed free AI binding required');
 assertClientCandidateScope({targets,clientId,grant,base,now});
 if(typeof objective!=='string'||objective.length<10||objective.length>1800||
    typeof acceptance!=='string'||acceptance.length<10||acceptance.length>1800)
   throw Error('Bounded independent acceptance specification required');
 if(Object.keys(baseFiles??{}).length>grant.maxFiles||Object.values(baseFiles??{}).some(v=>v!==null&&typeof v!=='string'))
  throw Error('Untrusted source file map');
 const references=referenceRepositories.length?selectReferenceArchitecture({catalog,grant,repositories:referenceRepositories,now}):{references:[]};
 const prompt={objective,acceptance,repository,branch,base,allowedRoots:grant.allowedRoots,allowedFiles:grant.allowedFiles,maxFiles:grant.maxFiles,maxTotalBytes:grant.maxTotalBytes,verifiedFiles:baseFiles,referencePatterns:references.references};
 const system='Return JSON only: {"changes":[{"op":"create|modify","path":"authorized/path","content":"full new UTF-8 file","beforeDigest":null or sha256 previous file}]}. Only use verified source map; null means new path. Never include credentials, customer records, deployment configuration or unauthorized paths. Each file change is independently reviewed before staging. Follow the acceptance specification without copying client private assets.';
 let reason='initial';
 for(let attempt=0;attempt<3;attempt++){
  const result=await ai.run(MODEL,{messages:[{role:'system',content:system},{role:'user',content:JSON.stringify({...prompt,feedback:attempt?{rejected:true,reason}:undefined})}],max_tokens:4096});
  try{
   const changes=parseGeneralAIResponse(result);
   const candidate=evaluateGeneralPreviewCandidate({grant,repository,branch,base,sourceSha,baseFiles,changes,now});
   return {candidate,attempts:attempt+1,requiresIndependentAcceptance:true,mayPublish:false};
  }catch(e){
   reason=String(e?.message??'invalid proposal').slice(0,150);
   if(attempt===2)throw Error('AI general candidate blocked after bounded attempts: '+reason);
  }
 }
 throw Error('General proposal exhausted');
}
// Only this wrapper is intended as the eventual external runtime entrypoint.
// No owner-signed general grants have been activated yet.
export async function proposeSignedGeneralPreview({entry,publicKey,revocationLedger,...input}){
 const grant=verifyGeneralPreviewAuthorization({entry,publicKey,revocationLedger,now:input.now});
 return proposeFromVerifiedGeneralGrant({...input,grant});
}
