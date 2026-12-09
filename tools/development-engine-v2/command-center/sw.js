// Static shell only. Never cache authenticated API responses, credentials or task data.
const CACHE='alpha-v2-command-center-static-v25';
const STATIC=['./','./index.html','./styles.css','./app.mjs','./model.mjs','./auth.mjs','./haptics.mjs','./notifications.mjs','./icon.svg','./manifest.webmanifest'];
self.addEventListener('install',event=>event.waitUntil(Promise.all([self.skipWaiting(),caches.open(CACHE).then(cache=>cache.addAll(STATIC))])));
self.addEventListener('activate',event=>event.waitUntil(Promise.all([self.clients.claim(),caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('alpha-v2-command-center-static-')&&k!==CACHE).map(k=>caches.delete(k))))])));
self.addEventListener('fetch',event=>{
 const request=event.request;
 if(request.method!=='GET'||request.destination===''&&new URL(request.url).pathname.includes('/api/'))return;
 const target=new URL(request.url),scope=new URL(self.registration.scope);
 if(target.origin!==scope.origin||!target.pathname.startsWith(scope.pathname)||target.pathname.includes('/api/'))return;
 const file=target.pathname.slice(scope.pathname.length);
 if(file&&!['index.html','styles.css','app.mjs','model.mjs','auth.mjs','haptics.mjs','notifications.mjs','icon.svg','manifest.webmanifest'].includes(file))return;
 event.respondWith(fetch(request).then(response=>{
  if(response.ok&&response.type==='basic'){const copy=response.clone();event.waitUntil(caches.open(CACHE).then(cache=>cache.put(request,copy)));}
  return response;
 }).catch(()=>caches.match(request)));
});

self.addEventListener('push',event=>{
 let payload={title:'Alpha Systems Agency',body:'Development status updated',url:'./'};
 try{const parsed=event.data?.json();if(parsed&&typeof parsed==='object')payload={...payload,...parsed}}catch{}
 const url=new URL(payload.url,self.registration.scope);
 if(url.origin!==self.location.origin||!url.pathname.startsWith(new URL(self.registration.scope).pathname))url.href=self.registration.scope;
 event.waitUntil(self.registration.showNotification(String(payload.title).slice(0,100),{
  body:String(payload.body).slice(0,250),tag:'alpha-v2-progress',icon:'./icon.svg',
  data:{url:url.href}
 }));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil(clients.openWindow(event.notification.data?.url||self.registration.scope));
});
