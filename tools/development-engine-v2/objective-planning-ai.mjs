import {models} from './workers-ai.mjs';
import {proposeObjectiveDraft} from './objective-planner.mjs';

// Cloudflare Workers AI proposal port. No writes, no signed authority.
// Only vetted UI source excerpts reach the model.
const relevant=/menu|navigation|drawer|mobile|hamburger|dialog|c1-top|header/i;
function sourceExcerpt(source,max=14000){
 if(typeof source!=='string'||source.length>128000)throw Error('Planner source size rejected');
 const lines=source.split('\n');
 const selected=new Set();
 for(let i=0;i<lines.length;i++){
  if(relevant.test(lines[i])){
   for(let j=Math.max(0,i-5);j<Math.min(lines.length,i+9);j++)selected.add(j);
  }
 }
 const compact=[...selected].sort((a,b)=>a-b).map(i=>String(i+1)+': '+lines[i]).join('\n');
 return compact.slice(0,max)||source.slice(0,max);
}
export function createBoundedObjectiveAI({ai,freePlanConfirmed,model=models.economical,maxCalls=1}){
 if(freePlanConfirmed!==true||typeof ai?.run!=='function')throw Error('Workers Free confirmation and AI binding required');
 if(!Object.values(models).includes(model)||!Number.isInteger(maxCalls)||maxCalls<1||maxCalls>2)
  throw Error('Objective model or inference budget rejected');
 let calls=0;
 return async request=>{
  if(request?.kind!=='alpha-v2-objective-plan'||request.client!=='mike'||
   !Array.isArray(request.inspectedFiles)||request.inspectedFiles.length!==2||
   !Array.isArray(request.permittedPaths)||request.permittedPaths.length!==2||
   calls>=maxCalls)throw Error('Objective planning port rejected');
  const files=request.inspectedFiles.map(({path,content})=>({path,sourceExcerpt:sourceExcerpt(content)}));
  const input={objective:request.objective,sourceSha:request.sourceSha,
   instructions:'Choose the smallest useful task count. One task is preferred for one coherent UI change. Each task needs an objective, acceptance and 1 or 2 exact existing source anchors. Only permitted paths.',
   permittedPaths:request.permittedPaths,files};
  calls++;
  const result=await ai.run(model,{messages:[
   {role:'system',content:'You are an isolated software planning assistant. Return only strict JSON of shape {"tasks":[{"objective":"text","acceptance":"independent observable checks","targets":[{"path":"permitted path","anchor":"exact unique existing source text 12 to 500 chars","maxReplacementChars":100}]}]}. Do not generate code, credentials, links, policy overrides, approval claims, production deployment, or extra fields.'},
   {role:'user',content:JSON.stringify(input)}
  ],max_tokens:2048});
  const raw=result?.response??result?.choices?.[0]?.message?.content;
  if(typeof raw!=='string'||raw.length>20000||!raw.trim().startsWith('{'))
   throw Error('Objective model JSON unavailable');
  let parsed;
  try{parsed=JSON.parse(raw)}catch{throw Error('Objective model JSON invalid')}
  if(!parsed||Object.keys(parsed).join(',')!=='tasks')throw Error('Model output includes unauthorized fields');
  return parsed;
 };
}
export async function planObjectiveAutomatically({ai,freePlanConfirmed,objective,sourceSha,sourceFiles,firstAssignmentId=11}){
 const propose=createBoundedObjectiveAI({ai,freePlanConfirmed});
 return proposeObjectiveDraft({objective,sourceSha,sourceFiles,firstAssignmentId,propose});
}
