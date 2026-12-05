import { assertAssignment011Candidate } from '../assignment011-scope.mjs';
const path='src/admin/Settings.tsx';
const expectedBase='6a0fd394602146f3de79e955143d5b39c0c14a5b';
const anchor='const registration = await navigator.serviceWorker.ready;';
export function readinessRepair(timeoutMs,message){
 if(!Number.isInteger(timeoutMs)||timeoutMs<1000||timeoutMs>9000||typeof message!=='string'||message.length>120||!/timed out/i.test(message)||!/try again/i.test(message))throw Error('Invalid bounded readiness parameters');
 return 'const registration = await (async () => { let timer: ReturnType<typeof setTimeout> | undefined; try { return await Promise.race([navigator.serviceWorker.ready, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('+JSON.stringify(message)+')), '+timeoutMs+'); })]); } finally { if (timer !== undefined) clearTimeout(timer); } })();';
}
export async function proposeAssignment011({ai,freePlanConfirmed,base,files}){
 if(freePlanConfirmed!==true || typeof ai?.run!=='function') throw Error('Free AI binding required');
 assertAssignment011Candidate({base,expectedBase,candidate:files});
 const source=files[path];
 if(!source.includes(anchor)||source.indexOf(anchor)!==source.lastIndexOf(anchor))throw Error('Expected unique readiness anchor');
 const result=await ai.run('@cf/qwen/qwen2.5-coder-32b-instruct',{messages:[{role:'system',content:'Return only JSON with timeoutMs (integer 1000 to 9000, recommended 8000) and message (under 120 characters, must include timed out and try again). Select parameters for a service worker readiness timeout. Trusted code implements the rejection and cleanup. Do not generate code.'},{role:'user',content:JSON.stringify({exactAnchor:anchor,objective:'Recover within 12 seconds without late registration'})}],max_tokens:1024});
 const raw=typeof result?.response==='string'?result.response:result?.response&&typeof result.response==='object'?JSON.stringify(result.response):null;
 if(typeof raw!=='string'||raw.length>8000)throw Error('Invalid AI response');
 const trimmed=raw.trim();
 const fenced=trimmed.match(/^\x60\x60\x60(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n\x60\x60\x60$/i);
 const parsed=JSON.parse(fenced?fenced[1]:trimmed);
 if(Object.keys(parsed).sort().join(',')!=='message,timeoutMs')throw Error('Invalid readiness schema');
 return {base,edits:[{path,before:anchor,after:readinessRepair(parsed.timeoutMs,parsed.message)}]};
}
