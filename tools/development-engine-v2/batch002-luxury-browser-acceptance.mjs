import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {readFile,writeFile,rm,mkdtemp} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const app=resolve(process.argv[2]??'.');
const {chromium}=createRequire(import.meta.url)(process.env.PILOT_PLAYWRIGHT??'playwright');
const {assets}=await import(pathToFileURL(join(app,'preview/cloudflare/baseline/worker/assets.mjs')));
const temporary=await mkdtemp(join(tmpdir(),'alpha-v2-luxury-browser-'));
const fixturePath=join(temporary,'fixture.mjs');
const source=await readFile(join(app,'scripts/authenticated-crm-fixture.mjs'),'utf8');
const anchor="      await wait(page.getByRole('link', { name: 'History' }).filter({ visible: true }).first())";
assert(source.includes(anchor),'Authenticated real UI fixture changed: review before editing');
const acceptance=`
      // Replacement Batch 002 isolated browser acceptance. Synthetic fixture only.
      const trigger=page.getByRole('button',{name:'Open navigation'});
      const navDialog=page.getByRole('dialog',{name:'Dashboard navigation'});
      if (width<1024) {
        await wait(trigger);
        const triggerTarget=await trigger.evaluate(el=>el.getBoundingClientRect().height);
        assert(triggerTarget>=40,'Mobile hamburger control too small');
        assert.equal(await trigger.getAttribute('aria-expanded'),'false');
        const buttonStyle=await trigger.evaluate(el=>{
          const c=getComputedStyle(el);
          return {background:c.backgroundImage,border:c.borderTopWidth,radius:c.borderTopLeftRadius};
        });
        assert(buttonStyle.background.includes('gradient'),'Premium button background missing');
        assert(Number.parseFloat(buttonStyle.border)>0 && Number.parseFloat(buttonStyle.radius)>=8);
        await trigger.click();
        await wait(navDialog);
        assert.equal(await trigger.getAttribute('aria-expanded'),'true');
        const close=navDialog.getByRole('button',{name:'Close navigation'});
        await wait(close);
        assert.equal(await close.getAttribute('aria-controls'),'c1-mobile-menu');
        assert.equal(await close.getAttribute('aria-expanded'),'true');
        assert(await navDialog.locator('.c1-menu-close-button .c1-menu-glyph > span').count()===3);
        assert(await navDialog.getByRole('link',{name:'Overview'}).isVisible());
        await close.click();
        await navDialog.waitFor({state:'hidden'});
        await page.waitForFunction(()=>document.querySelector('.c1-menu-trigger')?.getAttribute('aria-expanded')==='false');
        assert(await trigger.evaluate(el=>document.activeElement===el),'Close did not restore keyboard focus');
        await trigger.press('Enter');
        await wait(navDialog);
        await page.keyboard.press('Escape');
        await navDialog.waitFor({state:'hidden'});
        assert(await trigger.evaluate(el=>document.activeElement===el),'Escape did not restore focus');
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
        console.log('Batch 002 premium menu passed at '+width+'px');
      } else {
        assert.equal(await trigger.isVisible(),false,'Mobile button incorrectly shown on desktop');
        await wait(page.locator('.c1-desktop-rail'));
        assert(await page.locator('.c1-desktop-rail nav').isVisible(),'Desktop sidebar not available');
        console.log('Batch 002 desktop navigation preserved at '+width+'px');
      }
`;
const modified=source.replace(anchor,acceptance+'\n'+anchor);
await writeFile(fixturePath,modified,{flag:'wx'});
const server=createServer((req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname;
 if(req.method!=='GET'||path.startsWith('/api/'))return void res.writeHead(404).end();
 const entry=assets[path]??(path.startsWith('/admin')?assets['/admin/index.html']:null);
 if(!entry)return void res.writeHead(404).end();
 res.writeHead(200,{'content-type':entry[0]}).end(Buffer.from(entry[1],'base64'));
});
let browser;
try{
 const {authenticatedFixture}=await import(pathToFileURL(fixturePath).href);
 server.listen(0,'127.0.0.1');await once(server,'listening');
 browser=await chromium.launch({args:['--proxy-server=http://127.0.0.1:1','--disable-quic']});
 for(const width of [390,820,1440]){
  const result=await authenticatedFixture(browser,'http://127.0.0.1:'+server.address().port,'aksarbenlocksmiths','/admin/',width,false);
  assert(result.login&&result.navigation,'Synthetic login or navigation check failed');
 }
}finally{await browser?.close();server.close();await rm(temporary,{recursive:true,force:true})}
