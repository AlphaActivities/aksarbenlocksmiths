import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {getActivePushRegistration,getDevicePushSubscription} from './notifications.mjs';

function browserEnvironment(worker){
 const priorNavigator=Object.getOwnPropertyDescriptor(globalThis,'navigator');
 const priorWindow=Object.getOwnPropertyDescriptor(globalThis,'window');
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{serviceWorker:worker}});
 Object.defineProperty(globalThis,'window',{configurable:true,value:{isSecureContext:true}});
 return ()=>{
  if(priorNavigator)Object.defineProperty(globalThis,'navigator',priorNavigator);else delete globalThis.navigator;
  if(priorWindow)Object.defineProperty(globalThis,'window',priorWindow);else delete globalThis.window;
 };
}

test('refreshes a detached iOS worker once, never unsubscribes a device',async()=>{
 let subscriptions=0,updates=0,registrations=0;
 const subscription={endpoint:'https://example.invalid/apple/existing'};
 const registered={active:{state:'activated'},update:async()=>{updates++},pushManager:{
  getSubscription:async()=>{subscriptions++;if(subscriptions===1)throw Object.assign(new Error('Getting push subscription requires a service worker'),{name:'InvalidStateError'});return subscription;}
 }};
 const restore=browserEnvironment({register:async(path,options)=>{registrations++;assert.equal(path,'./sw.js');assert.equal(options.scope,'./');return registered;},ready:Promise.resolve(registered)});
 try{const result=await getDevicePushSubscription();assert.equal(result.subscription,subscription);assert.equal(subscriptions,2);assert.equal(updates,1);assert.equal(registrations,2);}
 finally{restore()}
});
test('uses existing active worker without refreshing or replacing subscription',async()=>{
 let updates=0,reads=0;
 const subscription={endpoint:'https://example.invalid/apple/old'};
 const registered={active:{state:'activated'},update:async()=>{updates++},pushManager:{getSubscription:async()=>{reads++;return subscription}}};
 const restore=browserEnvironment({register:async()=>registered,ready:Promise.resolve(registered)});
 try{assert.equal((await getDevicePushSubscription()).subscription,subscription);assert.equal(updates,0);assert.equal(reads,1)}finally{restore()}
});
test('fails closed with actionable diagnostic when detached worker remains broken',async()=>{
 let count=0;const reg={active:{state:'activated'},update:async()=>{},pushManager:{getSubscription:async()=>{count++;throw Object.assign(new Error('Getting push subscription requires a service worker'),{name:'InvalidStateError'})}}};
 const restore=browserEnvironment({register:async()=>reg,ready:Promise.resolve(reg)});
 try{await assert.rejects(getDevicePushSubscription(),/Close and reopen the Home Screen app/);assert.equal(count,2)}finally{restore()}
});
test('requires an activated worker before requesting a push subscription',async()=>{
 const pending={active:null,pushManager:{getSubscription:async()=>{throw Error('should not be called')}}};
 const active={active:{state:'activated'},pushManager:{getSubscription:async()=>null}};
 const restore=browserEnvironment({register:async()=>pending,ready:Promise.resolve(active)});
 try{assert.equal(await getActivePushRegistration(),active)}finally{restore()}
});
test('install never depends on offline cache and preserves push event listeners',()=>{
 const source=readFileSync(new URL('./sw.js',import.meta.url),'utf8');
 assert.match(source,/static-v31/);
 assert.match(source,/self\.addEventListener\('install',event=>event\.waitUntil\(self\.skipWaiting\(\)\)\)/);
 assert.doesNotMatch(source,/cache\.addAll\(STATIC\)/);
 assert.match(source,/self\.addEventListener\('push'/);
 assert.match(source,/self\.registration\.showNotification/);
 assert.match(source,/self\.addEventListener\('notificationclick'/);
 assert.match(source,/Never cache authenticated API responses/);
});
test('recovery never unregisters existing worker or revokes permission',()=>{
 const sources=['notifications.mjs','app.mjs','sw.js'].map(name=>readFileSync(new URL('./'+name,import.meta.url),'utf8')).join('\n');
 assert.doesNotMatch(sources,/\.unregister\(/);
 assert.doesNotMatch(sources,/\.unsubscribe\(/);
 assert.match(sources,/updateViaCache:'none'/);
 assert.match(sources,/getDevicePushSubscription/);
});
