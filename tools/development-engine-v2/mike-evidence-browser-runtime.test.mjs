import test from 'node:test';
import assert from 'node:assert/strict';
import {makeMikeEvidenceBrowser} from './mike-evidence-browser-runtime.mjs';
const env={ALPHA_V2_MIKE_EVIDENCE_ENABLED:'1',WORKERS_FREE_CONFIRMED:'1',ALPHA_VISUAL_BROWSER:{}};
test('disabled browser never launches',()=>{
  assert.throws(()=>makeMikeEvidenceBrowser({...env,WORKERS_FREE_CONFIRMED:'0'},()=>assert.fail()));
});
test('context failure closes browser',async()=>{
  let closed=0;
  const browser=makeMikeEvidenceBrowser(env,async()=>({newContext:async()=>{throw Error('failed')},close:async()=>{closed++}}));
  await assert.rejects(browser.newContext({}),/failed/);
  assert.equal(closed,1);
});
test('context cleanup closes browser even when context close fails',async()=>{
  let closed=0;
  const browser=makeMikeEvidenceBrowser(env,async binding=>{
    assert.equal(binding,env.ALPHA_VISUAL_BROWSER);
    return {newContext:async()=>({close:async()=>{throw Error('context failed')}}),close:async()=>{closed++}};
  });
  const context=await browser.newContext({});
  await assert.rejects(context.close(),/context failed/);
  assert.equal(closed,1);
});
