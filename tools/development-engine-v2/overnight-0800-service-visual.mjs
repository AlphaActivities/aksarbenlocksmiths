import {Buffer} from "node:buffer";
import {captureOvernight0800QueueAccents} from './overnight-0800-staging-visual.mjs';
import {overnight0800Widths,overnightVisualEvidenceDigest}
 from './trusted-runtime/overnight-0800-visual-evidence.mjs';

const origin='https://alpha-v2-visual-fixture.invalid';
const queue=origin+'/admin/queue';
const sha=/^[a-f0-9]{40}$/;
const digest=/^[a-f0-9]{64}$/;
const fixture={
 '/api/crm/session':{role:'staff',email:'visual-fixture@example.invalid',user_id:'visual-fixture'},
 '/api/crm/queue':{leads:[],attention:0,metrics:{}},
 '/api/crm/attention':{attention:0},
 '/api/crm/notifications':{active:[],history:[],attention:0}
};

// Browser access is a local simulation of the CRM data layer. HTML and CSS/JS
// come from the matched actual staging Worker through the private binding.
export async function collectOvernight0800ServiceVisual({browser,readDeployment,stagingCommit,candidate}) {
 if(typeof browser?.newContext!=='function'||typeof readDeployment!=='function'||
    !sha.test(stagingCommit??'')||candidate?.passed!==true||candidate.position!==1||
    !sha.test(candidate.sha??'')||!digest.test(candidate.digest??'')||
    !Number.isSafeInteger(candidate.runId)||candidate.runId<1)
  throw Error('Accepted candidate and private visual deployment required');
 const deployment=await readDeployment(stagingCommit);
 const {receipt}=deployment;
 if(receipt?.state!=='verified'||receipt.sha!==stagingCommit||
    !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(receipt.version??'')||
    !Number.isSafeInteger(receipt.runId)||receipt.runId<1||
    typeof deployment.readAsset!=='function'||typeof deployment.verifyVersion!=='function')
   throw Error('Exact private staging deployment not verified');
 const samples=[];
 for(const width of overnight0800Widths){
  const context=await browser.newContext({viewport:{width,height:1000},deviceScaleFactor:1,
   serviceWorkers:'block',reducedMotion:'reduce'});
  try{
   await context.routeWebSocket('**/*',socket=>socket.close());
   await context.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url());
    if(request.method()!=='GET'||url.origin!==origin||url.username||url.password)
     return route.abort();
    if(Object.hasOwn(fixture,url.pathname))return route.fulfill({json:fixture[url.pathname]});
    const path=url.pathname==='/admin/queue'?'/admin/index.html':url.pathname;
    if(path!=='/admin/index.html'&&!/^\/assets\/[A-Za-z0-9_-]{1,120}\.(js|css)$/.test(path))
     return route.abort();
    const asset=await deployment.readAsset(path);
    return route.fulfill({status:200,contentType:asset.type,body:Buffer.from(asset.body),
     headers:{'cache-control':'no-store'}});
   });
   const page=await context.newPage();
   const response=await page.goto(queue,{waitUntil:'domcontentloaded',timeout:20000});
   if(response?.status()!==200||page.url()!==queue)throw Error('Private staging queue assets unavailable');
   samples.push({width,rows:await captureOvernight0800QueueAccents(page,width)});
  }finally{
   await context.close();
  }
 }
 await deployment.verifyVersion();
 const proof={kind:'alpha-v2-service-bound-staging-visual',passed:true,authentication:'private-worker-binding',
  dataSource:'synthetic-queue',assignmentId:'8018',commit:receipt.sha,version:receipt.version,
  candidateDigest:candidate.digest,candidateSha:candidate.sha,browserRunId:candidate.runId,
  stagingRunId:receipt.runId,widths:[...overnight0800Widths],samples};
 return {...proof,evidenceDigest:await overnightVisualEvidenceDigest(proof)};
}
