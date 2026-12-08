// Isolated AI code proposal engine. No GitHub writes or deployment authority.
// Genuine model output is always untrusted until independent sandbox acceptance.
const HEX=/^[a-f0-9]{64}$/;
const SAFE=/^src\/admin\/[a-zA-Z0-9._-]+\.(?:tsx|css)$/;
const secret=/SUPABASE_SERVICE_ROLE|PRIVATE_KEY|BEGIN [A-Z ]+PRIVATE KEY|(?:sk_live_|Bearer )[A-Za-z0-9]{8,}/i;
const exact=(x,fields)=>x&&typeof x==='object'&&!Array.isArray(x)&&
 Object.keys(x).sort().join('|')===fields.slice().sort().join('|');
export function validateOvernightAICandidate({proposal,snapshots,authority}){
 if(!exact(proposal,['edits'])||!Array.isArray(proposal.edits)||
  proposal.edits.length<1||proposal.edits.length>2||
  !Array.isArray(snapshots)||snapshots.length<1||snapshots.length>2||
  authority?.verified!==true||authority.productionAllowed!==false||
  authority.additionalSpend!==0||!HEX.test(authority.manifestDigest??'')||
  !Array.isArray(authority.allowedPaths))throw Error('Unsigned AI candidate outside delegated scope');
 const paths=new Set();
 for(const edit of proposal.edits){
  if(!exact(edit,['path','before','after'])||typeof edit.path!=='string'||
   !SAFE.test(edit.path)||!authority.allowedPaths.includes(edit.path)||
   paths.has(edit.path)||typeof edit.before!=='string'||
   edit.before.length<12||edit.before.length>2500||
   typeof edit.after!=='string'||edit.after.length<1||edit.after.length>3500||
   edit.after===edit.before||secret.test(edit.before)||secret.test(edit.after))
   throw Error('Untrusted AI source edit outside safe candidate shape');
  const src=snapshots.find(f=>f.path===edit.path);
  if(!src||typeof src.excerpt!=='string'||src.excerpt.length>16000||
   !src.excerpt.includes(edit.before)||
   src.excerpt.indexOf(edit.before)!==src.excerpt.lastIndexOf(edit.before))
   throw Error('AI edit has no unique verified source anchor');
  paths.add(edit.path);
 }
 return true;
}
export function createOvernightAIProposal({
 ai,freePlanConfirmed,model,maxCalls=2
}={}){
 if(freePlanConfirmed!==true||typeof ai?.run!=='function'||
  typeof model!=='string'||!/^@cf\/[a-z0-9/_.-]+$/.test(model)||
  !Number.isInteger(maxCalls)||maxCalls<1||maxCalls>2)
  throw Error('Private bounded AI capacity and provider unavailable');
 let calls=0;
 return async ({objective,snapshots,authority,feedback=null})=>{
  if(calls>=maxCalls||typeof objective!=='string'||objective.length<10||
   objective.length>1200||secret.test(objective)||!Array.isArray(snapshots)||
   snapshots.length<1||snapshots.length>2||snapshots.some(f=>
    typeof f.path!=='string'||!SAFE.test(f.path)||typeof f.excerpt!=='string'||
    f.excerpt.length<12||f.excerpt.length>16000||secret.test(f.excerpt))||
   authority?.verified!==true||authority.productionAllowed!==false||
   authority.additionalSpend!==0||!HEX.test(authority.manifestDigest??'')||
   !Array.isArray(authority.allowedPaths)||
   snapshots.some(f=>!authority.allowedPaths.includes(f.path))||
   (feedback!==null&&(typeof feedback!=='string'||feedback.length>400||
      secret.test(feedback))))
   throw Error('Private overnight AI request rejected');
  calls++;
  const response=await ai.run(model,{
   messages:[
    {role:'system',content:'You propose untrusted code changes for a private test sandbox only. Respond with strict JSON exactly {"edits":[{"path":"...","before":"exact unique source anchor","after":"replacement"}]}. Only provided private admin paths. No shell, access policy changes, network credentials, production or permission edits.'},
    {role:'user',content:JSON.stringify({objective,snapshots,
     permittedPaths:authority.allowedPaths,feedback})}
   ],max_tokens:2400
  });
  const raw=response?.response??response?.choices?.[0]?.message?.content;
  if(typeof raw!=='string'||raw.length>17000||!raw.trim().startsWith('{'))
   throw Error('Overnight AI response unavailable');
  let proposal;
  try{proposal=JSON.parse(raw)}catch{throw Error('Overnight AI response was not valid JSON')}
  validateOvernightAICandidate({proposal,snapshots,authority});
  return Object.freeze({status:'untrusted-proposal',proposal,
   manifestDigest:authority.manifestDigest,modelCalls:calls});
 };
}
