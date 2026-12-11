// Build a self-contained Cloudflare Worker from the Command Center's audited static files.
// Cloudflare Access must be installed and verified BEFORE workers.dev is enabled.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const names=['index.html','styles.css','app.mjs','auth.mjs','model.mjs','haptics.mjs','notifications.mjs','sw.js','manifest.webmanifest','icon.svg'];
const host='alpha-v2-command-center.gta-alpha-activities.workers.dev';
export function buildWorkerSource(){
 const assets=Object.fromEntries(names.map(name=>['/'+name,readFileSync(new URL('./'+name,import.meta.url),'utf8')]));
 assets['/']=assets['/index.html'];
 return [
  `const HOST=${JSON.stringify(host)};`,
  `const ASSETS=${JSON.stringify(assets)};`,
  "const TYPES={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.webmanifest':'application/manifest+json; charset=utf-8'};",
  "const HEADERS={'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','X-Robots-Tag':'noindex, nofollow','Strict-Transport-Security':'max-age=31536000; includeSubDomains','Cross-Origin-Resource-Policy':'same-origin','Content-Security-Policy':\"default-src 'none'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; connect-src 'self' https://zkmpjxqalntloinlaxmh.supabase.co; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; manifest-src 'self'\"};",
  "export default {async fetch(request){",
  " const url=new URL(request.url);",
  " if(url.hostname!==HOST)return new Response('Not found',{status:404,headers:HEADERS});",
  " if(request.method!=='GET'&&request.method!=='HEAD')return new Response('Method not allowed',{status:405,headers:{...HEADERS,'Allow':'GET, HEAD'}});",
  " const path=url.pathname;",
  " if(path.startsWith('/api/')||!Object.prototype.hasOwnProperty.call(ASSETS,path))return new Response('Not found',{status:404,headers:HEADERS});",
  " const ext=path==='/'?'.html':path.slice(path.lastIndexOf('.'));",
  " return new Response(request.method==='HEAD'?null:ASSETS[path],{status:200,headers:{...HEADERS,'Content-Type':TYPES[ext]||'text/plain; charset=utf-8','Cache-Control':'no-store'}});",
  "}};"
 ].join('\n');
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)process.stdout.write(buildWorkerSource());
