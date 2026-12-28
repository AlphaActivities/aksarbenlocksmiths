// Trusted synthetic CSS fixture only. Never reads a live CRM or credentials.
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {decodeMikePngPixels} from './mike-png-pixels.review.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const need=v=>{if(!v)throw Error('synthetic capture denied')};
const pins={before:['e4b40f1e682ff58a1e8e56934fe84f78bb48739491c042910b9f38604fb12ec7','20px'],after:['d69b755fccd305fc68ecef27457aebf7e217dfd412b950ef2f1fc33eeecad8d9','28px']};
const HTML=Buffer.from('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/admin.css"></head><body><div class="c1-workspace"><main><h1>Synthetic browser fixture</h1>'+['urgent','due','scheduled'].map((g,i)=>'<section class="c1-queue-group c1-queue-'+g+'"><h2 class="c1-queue-heading">Fixture '+(i+1)+' <span class="c1-queue-count">1</span></h2><article class="c1-card">Synthetic fixture</article></section>').join('')+'</main></div></body></html>');
need(process.env.MIKE_DISPOSABLE_CHROMIUM==='yes'&&process.getuid()!==0);
let browser,stage='launch';
try{
 browser=await chromium.launch({channel:'chromium',headless:true,chromiumSandbox:true,timeout:12000,args:['--disable-background-networking','--disable-dev-shm-usage']});
 // Read Chrome's own internal sandbox status; no external navigation.
 stage='sandbox-page';
 const sandbox=await browser.newPage();
 await sandbox.goto('chrome://sandbox',{timeout:5000});
 const status=(await sandbox.locator('body').innerText()).replace(/\s+/g,' ');
 stage='sandbox-status';
 const namespace=/Namespace Sandbox[:\s]+Yes/i.test(status), seccomp=/Seccomp-BPF sandbox[:\s]+Yes/i.test(status);
 console.log('SANDBOX-STATUS namespace='+namespace+' seccomp='+seccomp);
 need(namespace&&seccomp);
 // Hold one sandbox page open briefly for host-side renderer observation.
 await new Promise(r=>setTimeout(r,2500));
 await sandbox.close();
 const rows=[];let total=0;
 for(const [phase,[digest,margin]] of Object.entries(pins)){
  stage='asset-'+phase;
  const css=await readFile(new URL('./'+phase+'.css',import.meta.url));
  need(sha(css)===digest&&css.length<=100000);
  for(const width of [390,820,1440]){
   stage='context-'+phase+'-'+width;
   const context=await browser.newContext({viewport:{width,height:1000},deviceScaleFactor:1,serviceWorkers:'block',acceptDownloads:false,reducedMotion:'reduce'});
   let requests=0,violation=false,served=0;
   try{
    await context.route('**/*',async route=>{
     const url=route.request().url();const method=route.request().method();
     const body=method==='GET'&&url==='https://fixture.invalid/admin/'?HTML:method==='GET'&&url==='https://fixture.invalid/admin.css'?css:null;
     if(!body||++requests>2||(served+=body.length)>100000){violation=true;return route.abort()}
     return route.fulfill({status:200,contentType:url.endsWith('.css')?'text/css':'text/html',body,headers:{'cache-control':'no-store','content-security-policy':"default-src 'none'; style-src 'self'; connect-src 'none'; form-action 'none'; base-uri 'none'"}});
    });
    await context.routeWebSocket('**/*',socket=>{violation=true;socket.close()});
    const page=await context.newPage();let errors=0;page.on('pageerror',()=>errors++);
    stage='navigation-'+phase+'-'+width;
    const response=await page.goto('https://fixture.invalid/admin/',{waitUntil:'load',timeout:5000});
    need(response?.status()===200&&page.url()==='https://fixture.invalid/admin/'&&!response.request().redirectedFrom());
    stage='computed-css-'+phase+'-'+width;
    const groups=await page.locator('.c1-queue-group').evaluateAll(ns=>ns.map(n=>{const s=getComputedStyle(n);return [s.marginTop,s.marginBottom,s.borderTopLeftRadius,s.borderInlineStartWidth,n.getBoundingClientRect().width]}));
    need(groups.length===3&&groups.every(g=>g[0]===margin&&g[1]===margin&&g[2]==='12px'&&g[3]==='5px'&&g[4]>0&&g[4]<=width));
    stage='image-'+phase+'-'+width;
    const bytes=await page.screenshot({type:'png',animations:'disabled',timeout:5000});
    need(bytes.length<=700000&&requests===2&&!violation&&errors===0);
    stage='decode-'+phase+'-'+width;
    const pixels=await decodeMikePngPixels(bytes);
    need(pixels.decoded===true&&pixels.complete===true&&pixels.width===width&&pixels.height===1000);
    total+=bytes.length;need(total<=4200000);
    rows.push({phase,width,pixelDigest:pixels.pixelDigest});
   }finally{await context.close()}
  }
 }
 stage='pair-check';
 need(rows.length===6&&[390,820,1440].every(w=>rows.find(x=>x.phase==='before'&&x.width===w).pixelDigest!==rows.find(x=>x.phase==='after'&&x.width===w).pixelDigest));
 // Nothing is persisted or uploaded; only synthetic non-sensitive counts.
 console.log('PASS: six synthetic PNG captures; 18 computed CSS groups; three distinct pixel pairs; Chrome namespace and Seccomp-BPF sandbox; bytes='+total);
}catch(e){const msg=String(e?.message??'');const code=/No usable sandbox|Failed to move to new namespace|Operation not permitted|permission denied/i.test(msg)?'sandbox-or-permission':/timeout/i.test(msg)?'timeout':'check-failed'; console.error('FAIL: sandboxed synthetic browser capture denied stage='+stage+' code='+code);process.exitCode=1}
finally{await browser?.close()}
