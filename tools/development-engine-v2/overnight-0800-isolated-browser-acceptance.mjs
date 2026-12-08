// Offline, exact signed Mike assignment 8018 visual rehearsal only.
// It NEVER writes to GitHub, Supabase, Cloudflare or live customer APIs.
// A separate signed durable claim, browser acceptance and receipt remain
// mandatory before anyone can call assignment 8018 operationally verified.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {verifyPublishedOvernight0800} from './trusted-runtime/overnight-0800-signer-readback.mjs';

const mode=process.argv[2],root=resolve(process.argv[3]??'.');
const req=JSON.parse(readFileSync(new URL('./requests/overnight-0800-disabled-registration.review.json',import.meta.url),'utf8'));
const approved=req.manifest.tasks[0];
const before='  border-inline-start: 3px solid var(--queue-accent);';
const after='  border-inline-start: 5px solid var(--queue-accent);';
const registration={batchId:'0800',manifestDigest:'940b7695ffa0d1ce3bc83b451035c8a34292b92d38e8889683dbee7309c705d7',
 approvalCommit:'bd0a41001e20133e9f1274b17ccbc6848ab29873',
 registrationVerified:true,taskCount:1,firstAssignmentId:8018,
 sourceCommit:'61a05e351c739933f35bf91bd21533b20cedf89f',
 sourceRef:'preview/cloudflare',allowedPaths:['src/admin/admin.css']};

assert.equal(req.batchId,'0800');
assert.equal(req.sourceCommit,registration.sourceCommit);
assert.equal(req.enabled,false);
assert.equal(approved.assignmentId,'8018');
assert.deepEqual(approved.execution.edits,[{path:'src/admin/admin.css',before,after}]);
assert.equal(approved.execution.base,registration.sourceCommit);
assert.equal(approved.execution.mode,'approved-edits');

if(mode==='prepare'){
 const verified=await verifyPublishedOvernight0800({registered:registration});
 assert.equal(verified.verified,true);
 assert.equal(verified.taskCount,1);
 assert.deepEqual(verified.approvedPaths,['src/admin/admin.css']);
 const path=join(root,'src/admin/admin.css');
 const source=readFileSync(path,'utf8');
 assert.equal(source.split(before).length-1,1,'Signed baseline CSS anchor must be unique');
 assert.equal(source.split(after).length-1,0,'Signed CSS change unexpectedly already present');
 const changed=source.replace(before,after);
 assert.equal(changed.length,source.length);
 writeFileSync(path,changed);
 assert.equal(readFileSync(path,'utf8'),changed);
 console.log(JSON.stringify({rehearsal:true,assignmentId:'8018',exactPath:'src/admin/admin.css',
  beforeHash:createHash('sha256').update(source).digest('hex'),
  afterHash:createHash('sha256').update(changed).digest('hex'),
  sourceCommit:registration.sourceCommit,productionAllowed:false,spendCents:0}));
}else if(mode==='accept'){
 const {chromium}=createRequire(import.meta.url)(process.env.PILOT_PLAYWRIGHT??'playwright');
 const {assets}=await import(pathToFileURL(join(root,'preview/cloudflare/baseline/worker/assets.mjs')));
 const fixtureSource=await readFile(join(root,'scripts/authenticated-crm-fixture.mjs'),'utf8');
 const needle="      await wait(page.getByRole('link', { name: 'History' }).filter({ visible: true }).first())";
 assert.equal(fixtureSource.split(needle).length-1,1,'Synthetic browser auth fixture changed');
 const evidence=resolve(process.env.ALPHA_V2_BROWSER_EVIDENCE_DIR??join(root,'overnight-0800-evidence'));
 mkdirSync(evidence,{recursive:true});
 const server=createServer((request,response)=>{
  const path=new URL(request.url,'http://localhost').pathname;
  if(request.method!=='GET'||path.startsWith('/api/'))return void response.writeHead(404).end();
  const asset=assets[path]??(path.startsWith('/admin')?assets['/admin/index.html']:null);
  if(!asset)return void response.writeHead(404).end();
  response.writeHead(200,{'content-type':asset[0]}).end(Buffer.from(asset[1],'base64'));
 });
 const scratch=await mkdtemp(join(tmpdir(),'alpha-0800-visual-'));
 let browser;
 try{
  server.listen(0,'127.0.0.1');await once(server,'listening');
  browser=await chromium.launch({args:['--proxy-server=http://127.0.0.1:1','--disable-quic']});
  const origin='http://127.0.0.1:'+server.address().port;
  for(const width of [390,820,1440]){
   const injected=`      await page.goto(origin+'/admin/queue');
      const cssRows=page.locator('.c1-queue-group');
      await cssRows.first().waitFor({state:'visible'});
      const proof=await cssRows.evaluateAll(groups=>groups.map(el=>{
       const style=getComputedStyle(el),accent=style.getPropertyValue('--queue-accent').trim();
       return {width:style.borderInlineStartWidth,color:style.borderInlineStartColor,accent};
      }));
      assert(proof.length>=3,'Callback queue sections missing');
      for(const row of proof){
       assert.equal(row.width,'5px','Signed callback stripe is not 5px');
       assert(/^rgb\\(/.test(row.color),'Accent border color missing');
       assert(/^#[0-9a-fA-F]{6}$/.test(row.accent),'Queue accent CSS variable altered');
      }
      await page.screenshot({path:process.env.ALPHA_V2_BROWSER_EVIDENCE_DIR+'/assignment-8018-'+${width}+'.png',fullPage:true});
      console.log('Assignment 8018 synthetic authenticated CSS browser proof '+${width}+'px '+JSON.stringify(proof));
`;
   const patched=fixtureSource.replace(needle,needle+'\n'+injected);
   const file=join(scratch,'fixture-'+width+'.mjs');
   await writeFile(file,patched,{flag:'wx'});
   const {authenticatedFixture}=await import(pathToFileURL(file).href);
   const result=await authenticatedFixture(browser,origin,'aksarbenlocksmiths','/admin/',width,false);
   assert(result.login&&result.navigation&&result.savedAfterReload,'Synthetic CRM acceptance incomplete');
   const bytes=await readFile(join(evidence,'assignment-8018-'+width+'.png'));
   const receipt={kind:'SYNTHETIC_REHEARSAL_ONLY',assignmentId:'8018',width,
    screenshotSha256:createHash('sha256').update(bytes).digest('hex'),
    authenticatedFixture:true,productionAllowed:false,additionalSpendCents:0};
   await writeFile(join(evidence,'assignment-8018-'+width+'.json'),JSON.stringify(receipt,null,2)+'\n');
  }
 }finally{
  await browser?.close();server.close();
  await rm(scratch,{recursive:true,force:true});
 }
}else throw Error('Unapproved overnight browser rehearsal mode');
