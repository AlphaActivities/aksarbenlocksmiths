import {approvedAnchorForTask,anchorReplacement} from '../approved-ai-anchor.mjs';

export async function proposeScopedAnchor({ai,freePlanConfirmed,approved,position,base,files}){
 if(freePlanConfirmed!==true||typeof ai?.run!=='function')throw Error('Free AI binding required');
 const plan=approvedAnchorForTask(approved,position);
 if(!plan||plan.base!==base)throw Error('Scoped AI authorization missing');
 const source=files?.[plan.path];
 if(typeof source!=='string'||source.indexOf(plan.anchor)<0||
    source.indexOf(plan.anchor)!==source.lastIndexOf(plan.anchor))
   throw Error('Scoped AI anchor unavailable');
 const task=approved.tasks[position-1],at=source.indexOf(plan.anchor);
 const excerpt=source.slice(Math.max(0,at-1000),Math.min(source.length,at+plan.anchor.length+1000));
 const result=await ai.run('@cf/qwen/qwen2.5-coder-32b-instruct',{
   messages:[
    {role:'system',content:'Return strictly one JSON object with exactly one key, replacement, whose value is a string. Replace only the exact authorized anchor. Do not include surrounding unchanged code, markdown, explanations, file paths, or other keys. The result will be quarantined and tested independently before any use. Never assume production permission.'},
    {role:'user',content:JSON.stringify({objective:task.objective,acceptance:task.acceptance,path:plan.path,exactAnchor:plan.anchor,nearbySource:excerpt,maxReplacementChars:plan.maxReplacementChars})}
   ],max_tokens:1024
 });
 const raw=typeof result?.response==='string'?result.response:
   result?.response&&typeof result.response==='object'?JSON.stringify(result.response):null;
 if(typeof raw!=='string'||raw.length>12000)throw Error('Scoped AI response invalid');
 const trimmed=raw.trim(),fence=trimmed.match(/^\x60\x60\x60(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n\x60\x60\x60$/i);
 const parsed=JSON.parse(fence?fence[1]:trimmed);
 if(!parsed||Array.isArray(parsed)||Object.keys(parsed).join(',')!=='replacement')throw Error('Scoped AI schema mismatch');
 anchorReplacement({approved,position,base,files,replacement:parsed.replacement});
 return {base,edits:[{path:plan.path,before:plan.anchor,after:parsed.replacement}]};
}
