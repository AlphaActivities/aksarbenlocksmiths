// Disposable bounded deployment read contract. No live asset URL/credentials.
// Trusted controller must pin release identity and manifest independently.
import {createHash} from 'node:crypto';
const sha=b=>createHash('sha256').update(b).digest('hex');
const hex=(x,n)=>typeof x==='string'&&x.length===n&&/^[a-f0-9]+$/.test(x);
const pathOK=p=>p==='/admin/index.html'||/^\/assets\/[A-Za-z0-9_-]{1,120}\.(css|js)$/.test(p);
const type=p=>p.endsWith('.html')?'text/html':p.endsWith('.css')?'text/css':'application/javascript';
const need=x=>{if(!x)throw Error('version asset review held')};
export function makeVersionAssetReview({mode,release,manifest,readIdentity,readAsset,verifyPermit,predebit}){
 need(mode==='disposable-fixture-only'&&hex(release?.commit,40)&&hex(release?.releaseDigest,64)&&hex(release?.manifestDigest,64)&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(release.version)&&Array.isArray(manifest)&&manifest.length>=1&&manifest.length<=8&&[readIdentity,readAsset,verifyPermit,predebit].every(f=>typeof f==='function'));
 const pinned=Object.freeze({commit:release.commit,version:release.version,releaseDigest:release.releaseDigest,manifestDigest:release.manifestDigest});
 const rows=manifest.map(a=>{need(pathOK(a?.path)&&hex(a.sha256,64)&&Number.isSafeInteger(a.length)&&a.length>0&&a.length<=1000000);return Object.freeze({path:a.path,sha256:a.sha256,length:a.length})});
 need(rows.filter(a=>a.path==='/admin/index.html').length===1&&new Set(rows.map(a=>a.path)).size===rows.length&&rows.reduce((n,a)=>n+a.length,0)<=3000000);
 need(sha(JSON.stringify(rows))===pinned.manifestDigest);
 let attempted=false;
 async function verify(slot){
  need(await verifyPermit(pinned)===true);
  need(await predebit(Object.freeze({kind:'identity',slot,release:pinned}))===true);
  const response=await readIdentity();
  need(response?.scope==='private-admin-visual-assets'&&response.commit===pinned.commit&&response.version===pinned.version&&response.releaseDigest===pinned.releaseDigest&&response.active===true);
 }
 return async()=>{
  need(!attempted);attempted=true;
  const map=new Map();await verify('opening');
  for(let i=0;i<rows.length;i++){
   const a=rows[i];need(await verifyPermit(pinned)===true);
   need(await predebit(Object.freeze({kind:'asset',slot:i+1,path:a.path,length:a.length,release:pinned}))===true);
   const response=await readAsset(Object.freeze({path:a.path,version:pinned.version}));
   need(response?.status===200&&response.redirected===false&&response.headers?.get('x-alpha-visual-version')===pinned.version&&response.headers.get('content-type')?.split(';')[0].trim()===type(a.path)&&response.headers.get('content-length')===String(a.length)&&response.headers.get('content-encoding')===null&&typeof response.body?.getReader==='function');
   const reader=response.body.getReader();let n=0,done=false;const bytes=Buffer.alloc(a.length);
   try{while(true){const part=await reader.read();if(part.done){done=true;break}need(part.value instanceof Uint8Array&&part.value.length<=a.length-n);bytes.set(part.value,n);n+=part.value.length}}finally{if(!done)await reader.cancel().catch(()=>{});reader.releaseLock()}
   need(n===a.length&&sha(bytes)===a.sha256);
   await verify('after-'+(i+1));map.set(a.path,bytes);
  }
  return Object.freeze({reviewOnly:true,providerEvidence:false,executionAuthorized:false,release:pinned,readAsset(path){need(map.has(path));return Object.freeze({type:type(path),body:Buffer.from(map.get(path))})}});
 };
}
