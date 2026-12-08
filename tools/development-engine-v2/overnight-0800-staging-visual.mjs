import {createHash} from 'node:crypto';

const origin='https://aksarben-admin-review.gta-alpha-activities.workers.dev';
const queue=origin+'/admin/queue';
const widths=[390,820,1440];
const colors={
 urgent:{accent:'#ffb4b4',color:'rgb(255, 180, 180)'},
 due:{accent:'#ffda94',color:'rgb(255, 218, 148)'},
 scheduled:{accent:'#b1d9ff',color:'rgb(177, 217, 255)'}
};
const sha=/^[a-f0-9]{40}$/;
const digest=/^[a-f0-9]{64}$/;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const crmPaths=new Set(['/api/crm/session','/api/crm/queue','/api/crm/attention','/api/crm/notifications']);

export function allowOvernight0800VisualRequest(method,value) {
 if(method!=='GET')return false;
 try{
  const url=new URL(value);
  return url.origin===origin&&!url.username&&!url.password&&(
   url.pathname==='/admin/queue'||crmPaths.has(url.pathname)||
   /^\/(?:admin\/)?(?:assets|images|fonts)\/[a-z0-9_./-]+$/i.test(url.pathname));
 }catch{return false}
}

export async function collectOvernight0800StagingVisual({browser,sessionState,readDeployment,receipt,candidateDigest}) {
 if(typeof browser?.newContext!=='function'||!sessionState||typeof sessionState!=='object'||
    typeof readDeployment!=='function'||receipt?.state!=='verified'||!sha.test(receipt.sha??'')||
    !uuid.test(receipt.version??'')||!digest.test(candidateDigest??''))
  throw Error('Trusted staging deployment and existing owner session required');
 const cookies=sessionState.cookies?.filter(cookie=>
  ['CF_Authorization','c1_access'].includes(cookie.name)&&
  cookie.domain?.replace(/^\./,'')===new URL(origin).hostname&&cookie.secure===true);
 if(!cookies||cookies.length!==2||new Set(cookies.map(cookie=>cookie.name)).size!==2)
  throw Error('Existing staging Access and CRM owner session required');
 const storageState={cookies,origins:[]};
 const checkDeployment=async()=>{
  const active=await readDeployment(receipt.sha);
  if(active?.state!=='verified'||active.sha!==receipt.sha||active.version!==receipt.version||
     active.accessRequired!==true||active.trafficPercent!==100)
   throw Error('Exact private staging deployment unavailable');
 };
 await checkDeployment();
 const samples=[];
 for(const width of widths){
  const context=await browser.newContext({viewport:{width,height:1000},deviceScaleFactor:1,
   reducedMotion:'reduce',serviceWorkers:'block',storageState});
  try{
   await context.route('**/*',route=>{
    const request=route.request();
    // Fetch no redirects so even an Access redirect can never leave staging.
    return allowOvernight0800VisualRequest(request.method(),request.url())
     ? route.fetch({maxRedirects:0}).then(response=>route.fulfill({response}))
     : route.abort();
   });
   const session=await context.request.get(origin+'/api/crm/session',{maxRedirects:0,timeout:15000});
   if(session.status()!==200||session.url()!==origin+'/api/crm/session'||
      !session.headers()['content-type']?.startsWith('application/json')||
      (await session.json()).role!=='josh_admin')
    throw Error('Authenticated staging owner session required');
   const page=await context.newPage();
   const response=await page.goto(queue,{waitUntil:'domcontentloaded',timeout:20000});
   if(response?.status()!==200||page.url()!==queue)throw Error('Private staging queue unavailable');
   const rows=[];
   for(const [kind,expected] of Object.entries(colors)){
    const group=page.locator('.c1-queue-group.c1-queue-'+kind);
    await group.waitFor({state:'visible',timeout:15000});
    await group.scrollIntoViewIfNeeded();
    const style=await group.evaluate(element=>{
     const s=getComputedStyle(element),r=element.getBoundingClientRect();
     return {width:s.borderInlineStartWidth,color:s.borderInlineStartColor,
      accent:s.getPropertyValue('--queue-accent').trim(),direction:s.direction,
      x:Math.ceil(r.left)+1,y:Math.ceil(r.top)+12};
    });
    if(style.width!=='5px'||style.color!==expected.color||style.accent!==expected.accent||
       style.direction!=='ltr'||style.x<0||style.x+2>width||style.y<0||style.y+6>1000)
     throw Error('Staged callback accent differs from the accepted candidate');
    // Record a tiny border-only sample. Customer fields never enter the evidence.
    const pixels=await page.screenshot({animations:'disabled',
     clip:{x:style.x,y:style.y,width:2,height:6}});
    rows.push({kind,width:style.width,color:style.color,accent:style.accent,pixelDigest:hash(pixels)});
   }
   samples.push({width,rows});
  }finally{
   await context.close();
  }
 }
 await checkDeployment();
 const proof={kind:'alpha-v2-authenticated-staging-visual',passed:true,ownerAuthenticated:true,
  assignmentId:'8018',commit:receipt.sha,version:receipt.version,candidateDigest,widths:[...widths],samples};
 return {...proof,evidenceDigest:hash(JSON.stringify(proof))};
}
