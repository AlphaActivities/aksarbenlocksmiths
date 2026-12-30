// Single-phase offline renderer candidate. Reuses the proven PR48 Chromium
// launch options and CSS acceptance. No network, no provider credentials.
// The trusted host must supply a signed verified asset manifest and securely
// collect stdout-independent private PNG files only after external closure.
import {chromium} from 'playwright';
import {readFile,writeFile,access,lstat} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {decodeMikePngPixels} from './mike-png-pixels.review.mjs';
const need=x=>{if(!x)throw Error('phase capture held')};
const sha=x=>createHash('sha256').update(x).digest('hex');
let browser;
try{
 need(process.env.MIKE_DISPOSABLE_CHROMIUM==='yes'&&process.getuid()!==0&&process.argv.length===4);
 const phase=process.argv[2],dir=resolve(process.argv[3]);
 need(['before','after'].includes(phase)&&dir==='/tmp/alpha-v2-phase-output');
 const {manifest,manifestDigest,maxBytesEach}=JSON.parse(await readFile('/fixture/input.json','utf8'));
 need(Array.isArray(manifest)&&manifest.length>0&&manifest.length<=8&&sha(JSON.stringify(manifest))===manifestDigest&&Number.isSafeInteger(maxBytesEach)&&maxBytesEach>=57&&maxBytesEach<=700000);
 const map=new Map();
 for(const a of manifest){
  need(a.path==='/admin/index.html'||/^\/assets\/[A-Za-z0-9_-]{1,120}\.(css|js)$/.test(a.path));
  need(!map.has(a.path)&&Number.isSafeInteger(a.length)&&a.length>0&&a.length<=1000000);
  const file='/fixture/assets'+a.path,info=await lstat(file);
  need(info.isFile()&&!info.isSymbolicLink()&&info.size===a.length);
  const b=await readFile(file);need(b.length===a.length&&sha(b)===a.sha256);
  map.set(a.path,b);
 }
 need(map.has('/admin/index.html')&&[...map.values()].reduce((n,x)=>n+x.length,0)<=3000000);
 await access(chromium.executablePath());
 browser=await chromium.launch({channel:'chromium',headless:true,chromiumSandbox:true,timeout:12000,ignoreDefaultArgs:['--disable-dev-shm-usage'],args:['--disable-background-networking']});
 const sandbox=await browser.newPage();
 await sandbox.goto('chrome://sandbox',{timeout:5000});
 await sandbox.getByText('Layer 1 Sandbox',{exact:true}).waitFor({timeout:5000});
 const rs=await sandbox.locator('#sandbox-status tr').evaluateAll(rs=>rs.map(r=>Array.from(r.querySelectorAll('td'),td=>td.textContent.trim())));
 const has=(k,v)=>rs.filter(r=>r.length===2&&r[0]===k).length===1&&rs.some(r=>r[0]===k&&r[1]===v);
 need(has('Layer 1 Sandbox','Namespace')&&has('PID namespaces','Yes')&&has('Network namespaces','Yes')&&has('Seccomp-BPF sandbox','Yes'));
 await new Promise(r=>setTimeout(r,2500));await sandbox.close();
 for(const width of [390,820,1440]){
  const ctx=await browser.newContext({viewport:{width,height:1000},deviceScaleFactor:1,serviceWorkers:'block',acceptDownloads:false,reducedMotion:'reduce'});
  let violation=false,requests=0,served=0;
  try{
   await ctx.route('**/*',async route=>{
    const u=new URL(route.request().url()),path=u.pathname==='/admin/'?'/admin/index.html':u.pathname;
    const body=u.origin==='https://fixture.invalid'&&!u.search&&!u.hash&&route.request().method()==='GET'?map.get(path):null;
    if(!body||++requests>16||(served+=body.length)>3000000){violation=true;return route.abort()}
    const type=path.endsWith('.html')?'text/html':path.endsWith('.css')?'text/css':'application/javascript';
    return route.fulfill({status:200,contentType:type,body,headers:{'cache-control':'no-store','content-security-policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-src 'none'; object-src 'none'"}});
   });
   await ctx.routeWebSocket('**/*',socket=>{violation=true;socket.close()});
   const page=await ctx.newPage();let errors=0;page.on('pageerror',()=>errors++);
   const r=await page.goto('https://fixture.invalid/admin/',{waitUntil:'load',timeout:5000});
   need(r?.status()===200&&page.url()==='https://fixture.invalid/admin/'&&!r.request().redirectedFrom());
   // No invented CRM data or fixture injection; missing app groups HOLD.
   const groups=await page.locator('.c1-queue-group').evaluateAll(ns=>ns.map(n=>{const s=getComputedStyle(n);return [s.marginTop,s.marginBottom,s.borderTopLeftRadius,s.borderInlineStartWidth,n.getBoundingClientRect().width]}));
   const margin=phase==='before'?'20px':'28px';
   need(groups.length===3&&groups.every(g=>g[0]===margin&&g[1]===margin&&g[2]==='12px'&&g[3]==='5px'&&g[4]>0&&g[4]<=width));
   const b=await page.screenshot({type:'png',animations:'disabled',timeout:5000});
   need(!violation&&errors===0&&b.length<=maxBytesEach);
   const px=await decodeMikePngPixels(b);need(px.decoded&&px.complete&&px.width===width&&px.height===1000);
   await writeFile(dir+'/'+width+'.png',b,{flag:'wx',mode:0o600});
  }finally{await ctx.close()}
 }
}catch{console.error('HOLD: single-phase review failed');process.exitCode=1}
finally{try{await browser?.close()}catch{process.exitCode=1}}
