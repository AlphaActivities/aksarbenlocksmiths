import test from 'node:test';
import assert from 'node:assert/strict';
import {makeMikeRuntimeProviders} from './mike-evidence-runtime-providers.mjs';
const env={ALPHA_V2_MIKE_EVIDENCE_ENABLED:'1',ALPHA_CLOUDFLARE_ACCOUNT:'ea4a4dad50a39fabf0db657c6788f924',MIKE_EVIDENCE_DEPLOYMENT_READ_TOKEN:'fixture',WORKERS_FREE_CONFIRMED:'1',ALPHA_VISUAL_BROWSER:{}};
const deps={postgres:()=>{},createClient:()=>{},authorizeEvidence:()=>{},acceptedEngineeringSha:'a'.repeat(40),signerCommit:'b'.repeat(40)};
test('disabled runtime never opens browser',async()=>{
 const create=makeMikeRuntimeProviders({...deps,openBrowser:()=>{throw Error('unexpected')}});
 await assert.rejects(create({}),/disabled/);
});
test('browser context closes session',async()=>{
 let closed=0;
 const create=makeMikeRuntimeProviders({...deps,openBrowser:async()=>({newContext:async()=>({close:async()=>{closed++}}),close:async()=>{closed++}})});
 const ports=await create(env);
 const context=await ports.browser.newContext({});
 await context.close();
 assert.equal(closed,2);
});
test('failed context creation closes session',async()=>{
 let closed=0;
 const create=makeMikeRuntimeProviders({...deps,openBrowser:async()=>({newContext:async()=>{throw Error('context failure')},close:async()=>{closed++}})});
 const ports=await create(env);
 await assert.rejects(ports.browser.newContext({}),/context failure/);
 assert.equal(closed,1);
});
