export async function requireOvernight0800BrowserCapacity(env,readLimits){
 if(env?.WORKERS_FREE_CONFIRMED!=='1'||env.ALPHA_V2_OVERNIGHT_SERVICE_VISUAL_ENABLED!=='1'||
    !env.ALPHA_VISUAL_BROWSER)
  throw Error('Private v4 browser launch is unavailable');
 const limits=readLimits??(await import('@cloudflare/playwright')).limits;
 const quota=await limits(env.ALPHA_VISUAL_BROWSER);
 if(!Number.isInteger(quota?.allowedBrowserAcquisitions)||quota.allowedBrowserAcquisitions<1||
    !Array.isArray(quota.activeSessions)||quota.activeSessions.length!==0)
  throw Error('Private v4 browser quota is unavailable');
}

export function makeOvernight0800BrowserLauncher(env,{launchSession,readLimits}={}){
 let started=false;
 return async()=>{
  if(started)throw Error('Private v4 browser launch is unavailable');
  started=true;
  await requireOvernight0800BrowserCapacity(env,readLimits);
  const binding=env.ALPHA_VISUAL_BROWSER;
  const launch=launchSession??(await import('@cloudflare/playwright')).launch;
  const browser=await launch(binding,{keep_alive:20000});
  let closed;
  const close=()=>{
   clearTimeout(deadline);
   return closed??=Promise.resolve().then(()=>browser.close());
  };
  const deadline=setTimeout(()=>{void close().catch(()=>{})},60000);
  return {newContext:options=>{
   if(closed)throw Error('Private v4 browser execution deadline exceeded');
   return browser.newContext(options);
  },close};
 };
}
