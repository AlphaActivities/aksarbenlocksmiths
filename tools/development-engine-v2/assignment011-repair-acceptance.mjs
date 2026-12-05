import { createServer } from 'node:http';
import { once } from 'node:events';
import { readFile, writeFile, rm, mkdtemp } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const app = resolve(process.argv[2] ?? '.');
const position = Number(process.argv[3] ?? 0);
if (![0,2,3,4,5,6,7,8,9].includes(position)) throw Error('Unsupported notification acceptance position');
const cardStructure = position >= 2;
const scenario = process.env.ALPHA_NOTIFICATION_SCENARIO ?? 'healthy';
if (!['healthy','denied','unsupported','push-disabled','pending-worker'].includes(scenario)) throw Error('Unknown scenario');
const { chromium } = createRequire(import.meta.url)(process.env.PILOT_PLAYWRIGHT ?? 'playwright');
const customChromium = process.env.PILOT_CHROMIUM
  ? (await import(pathToFileURL(resolve(process.env.PILOT_CHROMIUM)))).default : null;
const { assets } = await import(pathToFileURL(join(app, 'preview/cloudflare/baseline/worker/assets.mjs')));
const temporary = await mkdtemp(join(tmpdir(), 'alpha-pilot-browser-'));
const fixtureFile = pathToFileURL(join(temporary, 'fixture.mjs'));
let src = await readFile(join(app, 'scripts/authenticated-crm-fixture.mjs'), 'utf8');
src = src.replace('  const notes = []', `  const notes = []
  let registered = false;
  const settings = { push_enabled: ${scenario !== 'push-disabled'}, vapid_public_key: 'AQID', receipts: [],
    preferences:{inquiries:true,handoffs:true,follow_ups:true},
    devices:['iPhone','iPad','Android device','Desktop browser'].map((label,id)=>({id:String(id),label,refreshed_at:timestamp})) } `);
src = src.replace("        if (get && endpoint === 'session')", `        if (endpoint === 'settings') {
          if (get) return json(settings);
          if (method === 'POST') { settings.preferences = req.postDataJSON(); return json({ok:true}); }
        }
        if (path === '/api/crm/devices' && method === 'POST') {
          await new Promise(resolve => setTimeout(resolve, 650));
          registered = true;
          return json({ok:true});
        }
        if (path === '/api/crm/devices/current' && method === 'POST') return json({registered});
        if (path === '/api/crm/devices/0/test' && method === 'POST') {
          if (${position} >= 8) settings.receipts = [{device_id:'0',outbox_id:'synthetic-receipt',state:'accepted',confirmed_at:null}];
          return json({status:'provider_acceptance_only'});
        }
        if (path === '/api/crm/devices/0/confirm' && method === 'POST') {
          assert.equal(req.postDataJSON().outbox_id,'synthetic-receipt');
          settings.receipts[0].confirmed_at=timestamp;
          return json({ok:true});
        }
        if (get && endpoint === 'session')`).replaceAll('attention: 0','attention: 3');
src = src.replace('    const page = await context.newPage()', `    await context.addInitScript(() => {
      let current = null;
      const endpoint = 'https://push.example.invalid/synthetic-device';
      const subscription = {endpoint, options:{applicationServerKey:new Uint8Array([1,2,3]).buffer},
        toJSON:()=>({endpoint,keys:{p256dh:'fixture',auth:'fixture'}})};
      const registration = {pushManager:{getSubscription:async()=>current,subscribe:async()=>{current=subscription;return current;}}};
      Object.defineProperty(Notification,'permission',{get:()=> ${JSON.stringify(scenario === 'denied' ? 'denied' : 'granted')}});
      Object.defineProperty(navigator.serviceWorker,'ready',{get:()=>${scenario === 'pending-worker' ? 'new Promise(()=>{})' : 'Promise.resolve(registration)'}});
      navigator.serviceWorker.getRegistration=async()=>registration;
      if (${scenario === 'unsupported'}) delete window.PushManager;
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
      const register = page.getByRole('button',{name:'Enable Notifications',exact:true});
      const refresh = () => page.getByRole('button',{name:'Refresh this device registration',exact:true});
      const notice = ${position >= 5 ? "page.getByRole('region',{name:'Device notifications',exact:true}).getByRole('status').filter({hasText:/registered/i})" : "page.getByText('This device is registered. Send a test and confirm that you saw it.',{exact:true})"};
      ${position >= 3 ? `
      const styling = await register.evaluate(button => {
        const style = getComputedStyle(button);
        return { minTarget:button.getBoundingClientRect().height, border:parseFloat(style.borderTopWidth),
          radius:parseFloat(style.borderTopLeftRadius), background:style.backgroundColor, weight:style.fontWeight };
      });
      ${process.env.ALPHA_BATCH904 === '1' ? `
      const improvement = await register.evaluate(button => {
        const r = button.getBoundingClientRect();
        return {height:r.height,weight:Number(getComputedStyle(button).fontWeight),visible:r.left>=0&&r.right<=innerWidth};
      });
      assert(improvement.height>=48 && improvement.weight>=700 && improvement.visible,'Batch 904 visual improvement missing');
      ` : ''}
      ${process.env.ALPHA_BATCH905 === '1' ? `
      assert(await register.evaluate(button => button.classList.contains('c1-enrollment-action') && button.getBoundingClientRect().height >= 48 && button.getBoundingClientRect().right <= innerWidth),'Batch 905 coordinated style missing');
      ` : ''}
      const secondary = await page.getByRole('button',{name:'Refresh status',exact:true}).evaluate(button => {
        const style = getComputedStyle(button);
        return { background:style.backgroundColor,weight:style.fontWeight };
      });
      assert(styling.minTarget >= 44 && styling.border > 0 && styling.radius >= 8 &&
        (styling.background !== secondary.background || styling.weight !== secondary.weight),
        'Registration needs a visible primary style and a 44px touch target');
      ` : ''}
      ${scenario !== 'healthy' ? `
      if (${scenario === 'pending-worker'}) {
        await register.click();
        const pending = page.getByRole('button',{name:'Registering…',exact:true});
        await wait(pending);
        assert(await pending.isDisabled());
        await page.getByRole('button',{name:'Enable Notifications',exact:true}).waitFor({state:'visible',timeout:12000});
        assert(await page.getByRole('button',{name:'Enable Notifications',exact:true}).isEnabled());
        await wait(page.getByRole('status').filter({hasText:/service worker|registration|try again/i}));
        assert.equal(registered,false);
      } else {
        assert(await register.isDisabled(), 'Expected disabled registration control');
        assert.equal(registered,false);
      }
      console.log('Observed baseline scenario: ${scenario}');
      return {login:true,navigation:true};
      ` : ''}
      await register.click();
      ${position >= 4 ? `
      const registering = page.getByRole('button',{name:'Registering…',exact:true});
      await wait(registering);
      assert(await registering.isDisabled());
      ` : ''}
      await wait(notice);
      assert.equal(registered,true);
      await refresh().click();
      ${position >= 7 ? `
      const refreshing = page.getByRole('button',{name:'Refreshing…',exact:true});
      await wait(refreshing);
      assert(await refreshing.isDisabled());
      ` : ''}
      await wait(refresh());
      ${position >= 7 ? "await wait(page.getByRole('status').filter({hasText:/registration refreshed/i}));" : 'await wait(notice);'}
      const preference = page.getByRole('checkbox',{name:'New website inquiries'});
      await preference.click();
      await wait(page.getByText('Preferences saved.',{exact:true}));
      assert.equal(settings.preferences.inquiries,false);
      await page.getByRole('button',{name:'Send test to this device',exact:true}).first().click();
      await wait(page.getByText('Provider accepted the test. Check this device for the alert.',{exact:true}));
      ${position >= 8 ? `
      await page.getByRole('button',{name:'I saw this alert on iPhone',exact:true}).click();
      await wait(page.getByText(/Receipt confirmed/));
      assert.equal(settings.receipts[0].confirmed_at,timestamp);
      ` : ''}
      ${position >= 9 ? `
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true);
      assert.equal(await page.getByRole('heading',{name:'Registered devices',exact:true}).count(),1);
      assert.equal(await page.getByRole('button',{name:'Send test to this device',exact:true}).count(),4);
      ` : ''}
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
    console.log(width+'px: baseline scenario '+scenario+' observed');
  }
} finally { await browser?.close(); server.close(); await rm(temporary,{recursive:true,force:true}); }
