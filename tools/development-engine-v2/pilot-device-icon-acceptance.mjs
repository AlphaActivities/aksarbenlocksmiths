import { createServer } from 'node:http';
import { once } from 'node:events';
import { readFile, writeFile, rm, mkdtemp } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const app = resolve(process.argv[2] ?? '.');
const cardStructure = process.argv[3] === '2';
const { chromium } = createRequire(import.meta.url)(process.env.PILOT_PLAYWRIGHT ?? 'playwright');
const customChromium = process.env.PILOT_CHROMIUM
  ? (await import(pathToFileURL(resolve(process.env.PILOT_CHROMIUM)))).default : null;
const { assets } = await import(pathToFileURL(join(app, 'preview/cloudflare/baseline/worker/assets.mjs')));
const temporary = await mkdtemp(join(tmpdir(), 'alpha-pilot-browser-'));
const fixtureFile = pathToFileURL(join(temporary, 'fixture.mjs'));
let src = await readFile(join(app, 'scripts/authenticated-crm-fixture.mjs'), 'utf8');
src = src.replace('  const notes = []', `  const notes = []
  let registered = false;
  const settings = { push_enabled: true, vapid_public_key: 'AQID', receipts: [],
    preferences:{inquiries:true,handoffs:true,follow_ups:true},
    devices:['iPhone','iPad','Android device','Desktop browser'].map((label,id)=>({id:String(id),label,refreshed_at:timestamp})) } `);
src = src.replace("        if (get && endpoint === 'session')", `        if (endpoint === 'settings') {
          if (get) return json(settings);
          if (method === 'POST') { settings.preferences = req.postDataJSON(); return json({ok:true}); }
        }
        if (path === '/api/crm/devices' && method === 'POST') { registered = true; return json({ok:true}); }
        if (path === '/api/crm/devices/current' && method === 'POST') return json({registered});
        if (path === '/api/crm/devices/0/test' && method === 'POST') return json({status:'provider_acceptance_only'});
        if (get && endpoint === 'session')`).replaceAll('attention: 0','attention: 3');
src = src.replace('    const page = await context.newPage()', `    await context.addInitScript(() => {
      let current = null;
      const endpoint = 'https://push.example.invalid/synthetic-device';
      const subscription = {endpoint, options:{applicationServerKey:new Uint8Array([1,2,3]).buffer},
        toJSON:()=>({endpoint,keys:{p256dh:'fixture',auth:'fixture'}})};
      const registration = {pushManager:{getSubscription:async()=>current,subscribe:async()=>{current=subscription;return current;}}};
      Object.defineProperty(Notification,'permission',{get:()=> 'granted'});
      Object.defineProperty(navigator.serviceWorker,'ready',{get:()=>Promise.resolve(registration)});
      navigator.serviceWorker.getRegistration=async()=>registration;
    });
    const page = await context.newPage()`);
src = src.replace("      await page.goto(origin + '/admin/leads/' + recordId)", `
      const navigate = async name => {
        const menu = page.getByRole('button',{name:'Open navigation'});
        if (await menu.isVisible()) await menu.click();
        await page.getByRole('link',{name,exact:true}).filter({visible:true}).first().click();
      };
      await page.evaluate(() => { window.__pilotHeader = document.querySelector('header.c1-top'); });
      await navigate('My Settings');
      await wait(page.getByRole('heading',{name:'Device notifications'}));
      ${cardStructure ? `
      const enrollCard = page.getByRole('region',{name:'Device notifications',exact:true});
      const devicesCard = page.getByRole('region',{name:'Registered devices',exact:true});
      await wait(enrollCard.getByRole('button',{name:'Enable Notifications',exact:true}));
      await wait(enrollCard.getByText('Browser permission:',{exact:false}));
      await wait(enrollCard.getByText('Current device:',{exact:false}));
      await wait(devicesCard.getByRole('heading',{name:'iPhone',exact:true}));
      assert.equal(await enrollCard.getByRole('heading',{name:'iPhone',exact:true}).count(),0);
      ` : ''}
      for (const [name, icon] of [['iPhone','📱'],['iPad','▣'],['Android device','📱'],['Desktop browser','🖥️']]) {
        const heading = page.getByRole('heading',{name,exact:true});
        await wait(heading);
        assert.equal(await heading.locator('span[aria-hidden=true]').textContent(),icon);
      }
      await page.getByRole('button',{name:'Enable Notifications',exact:true}).click();
      await wait(page.getByText('This device is registered. Send a test and confirm that you saw it.',{exact:true}));
      assert.equal(registered,true);
      await page.getByRole('button',{name:'Refresh this device registration',exact:true}).click();
      await wait(page.getByText('This device is registered. Send a test and confirm that you saw it.',{exact:true}));
      const preference = page.getByRole('checkbox',{name:'New website inquiries'});
      await preference.click();
      await wait(page.getByText('Preferences saved.',{exact:true}));
      assert.equal(settings.preferences.inquiries,false);
      await page.getByRole('button',{name:'Send test to this device',exact:true}).first().click();
      await wait(page.getByText('Provider accepted the test. Check this device for the alert.',{exact:true}));
      await wait(page.getByRole('link',{name:'3 pending attention items'}));
      await navigate('Overview');
      await wait(page.getByRole('heading',{name:'Overview'}));
      assert(await page.evaluate(() => window.__pilotHeader === document.querySelector('header.c1-top')));
      assert.equal(await page.locator('.c1-entrance').count(),0);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true);
      await page.goto(origin + '/admin/leads/' + recordId)`);
for (const marker of ['let registered = false', "name:'Enable Notifications'",
  'span[aria-hidden=true]', 'window.__pilotHeader', 'settings.preferences.inquiries']) {
  if (!src.includes(marker)) throw Error('The authenticated fixture no longer matches the device acceptance harness');
}
await writeFile(fixtureFile,src,{flag:'wx'});
const server=createServer((req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  if(req.method!=='GET'||path.startsWith('/api/'))return void res.writeHead(404).end();
  const entry=assets[path]??(path.startsWith('/admin')?assets['/admin/index.html']:null);
  if(!entry)return void res.writeHead(404).end();
  res.writeHead(200,{'content-type':entry[0]}).end(Buffer.from(entry[1],'base64'));
});
let browser;
try {
  const {authenticatedFixture}=await import(fixtureFile.href);
  server.listen(0,'127.0.0.1'); await once(server,'listening');
  browser=await chromium.launch({executablePath:customChromium ? await customChromium.executablePath() : undefined,args:[...(customChromium?.args ?? []).filter(x=>x!=='--disable-web-security'),'--proxy-server=http://127.0.0.1:1','--disable-quic']});
  for(const width of [390,820,1440]){
    const result=await authenticatedFixture(browser,'http://127.0.0.1:'+server.address().port,'aksarbenlocksmiths','/admin/',width,false);
    if(!result.login||!result.navigation) throw Error('Acceptance evidence missing');
    console.log(width+'px: device icons, registration, refresh, preferences, test alert, badge and persistent navigation passed');
  }
} finally { await browser?.close(); server.close(); await rm(temporary,{recursive:true,force:true}); }
