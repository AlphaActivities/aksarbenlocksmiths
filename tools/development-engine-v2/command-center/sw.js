// Static shell only. Never cache authenticated API responses, credentials or task data.
const CACHE='alpha-v2-command-center-static-v3';
const STATIC=['./','./index.html','./styles.css','./app.mjs','./model.mjs','./auth.mjs','./haptics.mjs','./icon.svg','./manifest.webmanifest'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(STATIC))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('alpha-v2-command-center-static-')&&k!==CACHE).map(k=>caches.delete(k))))));
self.addEventListener('fetch',event=>{
 const request=event.request;
 if(request.method!=='GET'||request.destination===''&&new URL(request.url).pathname.includes('/api/'))return;
 const target=new URL(request.url),scope=new URL(self.registration.scope);
 if(target.origin!==scope.origin||!target.pathname.startsWith(scope.pathname)||target.pathname.includes('/api/'))return;
 const file=target.pathname.slice(scope.pathname.length);
 if(file&&!['index.html','styles.css','app.mjs','model.mjs','auth.mjs','haptics.mjs','icon.svg','manifest.webmanifest'].includes(file))return;
 event.respondWith(fetch(request).then(response=>{
  if(response.ok&&response.type==='basic'){const copy=response.clone();event.waitUntil(caches.open(CACHE).then(cache=>cache.put(request,copy)));}
  return response;
 }).catch(()=>caches.match(request)));
});
