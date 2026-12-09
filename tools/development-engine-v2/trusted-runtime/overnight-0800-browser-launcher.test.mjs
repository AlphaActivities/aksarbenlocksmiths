import assert from 'node:assert/strict';
import test from 'node:test';
import {makeOvernight0800BrowserLauncher} from './overnight-0800-browser-launcher.mjs';
import {makeOvernight0800V4Execution} from './overnight-0800-v4-execution.mjs';

const binding={};
const env={WORKERS_FREE_CONFIRMED:'1',ALPHA_V2_OVERNIGHT_SERVICE_VISUAL_ENABLED:'1',
 ALPHA_VISUAL_BROWSER:binding};

test('v4 browser stays closed when free usage is unconfirmed or account quota is busy',async()=>{
 const launchSession=()=>assert.fail('Unexpected browser acquisition');
 const readLimits=async()=>({allowedBrowserAcquisitions:1,activeSessions:[{id:'active'}]});
 await assert.rejects(makeOvernight0800BrowserLauncher({...env,WORKERS_FREE_CONFIRMED:'0'},
  {launchSession,readLimits})(),/unavailable/);
 await assert.rejects(makeOvernight0800BrowserLauncher(env,{launchSession,readLimits})(),/quota/);
 assert.throws(()=>makeOvernight0800V4Execution({env,postgresFactory:()=>assert.fail('Unexpected DB')}),
  /execution is disabled/);
});

test('v4 browser session is bounded, single use, and closes exactly once',async()=>{
 let closes=0;
 const launchBrowser=makeOvernight0800BrowserLauncher(env,{
  readLimits:async actual=>{assert.equal(actual,binding);return {allowedBrowserAcquisitions:1,activeSessions:[]}},
  launchSession:async(actual,opts)=>{
   assert.equal(actual,binding);
   assert.deepEqual(opts,{keep_alive:20000});
   return {newContext:async x=>x,close:async()=>{closes++}};
  }
 });
 const browser=await launchBrowser();
 try{
  assert.deepEqual(await browser.newContext({width:390}),{width:390});
  await assert.rejects(launchBrowser(),/unavailable/);
 }finally{await browser.close()}
 await browser.close();
 assert.equal(closes,1);
 assert.throws(()=>browser.newContext({}),/deadline/);
});
