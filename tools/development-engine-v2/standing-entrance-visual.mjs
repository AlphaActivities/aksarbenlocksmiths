import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const app=resolve(process.argv[2]??'.');
const {chromium}=createRequire(import.meta.url)(process.env.PILOT_PLAYWRIGHT??'playwright');
const {assets}=await import(pathToFileURL(join(app,'preview/cloudflare/baseline/worker/assets.mjs')));
const fixtureSource=await readFile(join(app,'scripts/authenticated-crm-fixture.mjs'),'utf8');
const needle="    if (mike) {\n      await wait(page.getByRole('link', { name: 'History' }).filter({ visible: true }).first())";
assert(fixtureSource.includes(needle),'Pinned authenticated fixture changed');
assert(fixtureSource.includes("reducedMotion: 'reduce'"),'Reduced-motion fixture changed');
assert(fixtureSource.includes("attention: 0"),'Attention fixture changed');
const temporary=await mkdtemp(join(tmpdir(),'alpha-standing-visual-'));
const server=createServer((req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname;
 if(req.method!=='GET'||path.startsWith('/api/'))return void res.writeHead(404).end();
 const file=assets[path]??(path.startsWith('/admin')?assets['/admin/index.html']:null);
 if(!file)return void res.writeHead(404).end();
 res.writeHead(200,{'content-type':file[0]}).end(Buffer.from(file[1],'base64'));
});
let browser;
try{
 server.listen(0,'127.0.0.1');await once(server,'listening');
 browser=await chromium.launch({args:['--proxy-server=http://127.0.0.1:1','--disable-quic']});
 const origin='http://127.0.0.1:'+server.address().port;
 for(const [width,count] of [[390,3],[820,1],[1440,105],[390,0]]){
  const injected=`    if (mike) {
      const checkCount=${count};
      if(checkCount>0){
        const bell=page.locator('.c1-launch-bell');
        await wait(bell);
        const countBadge=bell.locator('.c1-launch-bell-count');
        const pill=bell.locator('.c1-launch-bell-message');
        await wait(countBadge);
        assert.equal((await countBadge.textContent()).trim(),checkCount>99?'99+':String(checkCount));
        assert.match((await pill.textContent()).trim(),new RegExp('^'+checkCount+' active notification'+(checkCount===1?'$':'s$')));
        const geometry=await bell.evaluate(el=>{
          const b=el.getBoundingClientRect(),badge=el.querySelector('.c1-launch-bell-count');
          const pill=el.querySelector('.c1-launch-bell-message');
          const icon=el.querySelector('svg');
          const bs=getComputedStyle(badge),ps=getComputedStyle(pill);
          return {left:b.left,right:b.right,iconWidth:icon?.getBoundingClientRect().width,
            badgeColor:bs.backgroundColor,border:parseFloat(ps.borderTopWidth),radius:parseFloat(ps.borderTopLeftRadius),bellColor:icon?getComputedStyle(icon).color:'',pillBorderColor:ps.borderTopColor,
            animation:icon?getComputedStyle(icon).animationName:'none',pillRight:pill?.getBoundingClientRect().right,iconRight:icon?.getBoundingClientRect().right,pillLeft:pill?.getBoundingClientRect().left,textSize:parseFloat(ps.fontSize),background:ps.backgroundColor,centerOffset:Math.abs((icon?.getBoundingClientRect().top+icon?.getBoundingClientRect().bottom)/2-(pill?.getBoundingClientRect().top+pill?.getBoundingClientRect().bottom)/2)};
        });
        assert(geometry.left>=0&&geometry.right<=width+1&&geometry.pillRight<=width+1,'Entrance badge overflows viewport');
        assert(geometry.iconWidth>=24,'Notification bell is too small');
        assert.equal(geometry.badgeColor,'rgb(169, 47, 48)','Notification badge is not approved red');
        if(process.env.ALPHA_V2_REQUIRE_BARE_NOTIFICATION==='1'){
          assert.equal(geometry.border,0,'Notification must have no border');
          assert.equal(geometry.radius,0,'Notification must have no pill radius');
          assert(['rgba(0, 0, 0, 0)','transparent'].includes(geometry.background),'Notification background must be transparent');
          assert.equal(geometry.textSize,16,'Notification text must be 16px');
          assert(geometry.pillLeft-geometry.iconRight>=14,'Bell and notification text are too close');
          assert(geometry.centerOffset<6,'Bell and notification are not vertically aligned');
        } else {
          assert(geometry.border>=1&&geometry.radius>=12,'Gold notification pill missing');
          assert.equal(geometry.pillBorderColor,'rgb(228, 196, 141)','Notification pill border must be gold');
        }
        assert.equal(geometry.bellColor,'rgb(228, 196, 141)','Notification bell must remain gold');
        assert(geometry.animation!=='none','Bell animation missing');
        if(process.env.ALPHA_V2_REQUIRE_WOBBLE==='1'){
          const motion=await bell.evaluate(el=>{
            const icon=el.querySelector('svg'),badge=el.querySelector('.c1-launch-bell-count');
            const a=icon.getAnimations().find(x=>x.animationName==='c1-bell-wobble');
            const timing=a?.effect.getTiming();
            const frames=a?.effect.getKeyframes().map(f=>({offset:f.offset,transform:f.transform}));
            return {name:getComputedStyle(icon).animationName,origin:getComputedStyle(icon).transformOrigin,duration:timing?.duration,delay:timing?.delay,frames,badgeAnimation:getComputedStyle(badge).animationName,spinner:getComputedStyle(document.querySelector('.c1-ring')).animationName};
          });
          assert.equal(motion.name,'c1-bell-wobble');
          assert.equal(motion.duration,3100);
          assert.equal(motion.delay,1000);
          assert.equal(parseFloat(motion.origin.split(' ')[1]),0);
          assert.equal(motion.badgeAnimation,'none');
          assert.equal(motion.spinner,'c1-spin');
          const angles=motion.frames.map(f=>Number(/^rotate\\((-?\\d+)deg\\)$/.exec(f.transform)?.[1]));
          assert(angles.every(Number.isFinite),'Unexpected bell transform');
          assert.deepEqual(angles,[0,0,-17,14,-10,6,-2,0,0]);
        }
      } else {
        await page.waitForTimeout(1250);
        assert.equal(await page.locator('.c1-launch-bell').count(),0,'Zero attention must not show a notification');
      }
      await page.getByRole('button',{name:'Skip introduction'}).click();
      await page.locator('.c1-entrance').waitFor({state:'hidden'});
      await wait(page.getByRole('link', { name: 'History' }).filter({ visible: true }).first())`;
  const src=fixtureSource.replaceAll('attention: 0','attention: '+count)
    .replace("reducedMotion: 'reduce'","reducedMotion: 'no-preference'")
    .replace(needle,()=>injected);
  const dest=join(temporary,'fixture-'+width+'-'+count+'.mjs');
  await writeFile(dest,src,{flag:'wx'});
  const {authenticatedFixture}=await import(pathToFileURL(dest).href);
  const result=await authenticatedFixture(browser,origin,'aksarbenlocksmiths','/admin/',width,false);
  if(!result.login||!result.navigation)throw Error('Authenticated visual evidence missing');
  console.log('Standing entrance visual acceptance passed '+width+'px attention='+count);
 }
}finally{await browser?.close();server.close();await rm(temporary,{recursive:true,force:true});}
