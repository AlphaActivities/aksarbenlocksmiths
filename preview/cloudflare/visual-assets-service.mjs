const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const ADMIN='/admin/index.html';
const BUNDLE=/^\/assets\/[A-Za-z0-9_-]{1,120}\.(?:js|css)$/;

export function buildPrivateVisualAssetMap({html,assets}) {
 if(typeof html!=='string'||!Object.hasOwn(assets,ADMIN))throw Error('Admin build unavailable');
 const paths=[...new Set([...html.matchAll(/(?:href|src)="(\/assets\/[A-Za-z0-9_-]+\.(?:js|css))"/g)]
  .map(match=>match[1]))];
 if(!paths.some(path=>path.endsWith('.css'))||!paths.some(path=>path.endsWith('.js'))||paths.length>16)
  throw Error('Admin entry asset manifest invalid');
 return Object.fromEntries([ADMIN,...paths].map(path=>{
  if(!Object.hasOwn(assets,path))throw Error('Admin entry asset missing');
  return [path,assets[path]];
 }));
}

export function makePrivateVisualAssetService({assets,metadata}) {
 const version=metadata?.id;
 if(!UUID.test(version??'')||!Object.hasOwn(assets,ADMIN))
  throw Error('Private visual staging identity unavailable');
 return {
  readIdentity(){
   return {version,scope:'private-admin-visual-assets'};
  },
  readAsset(input){
   if(!input||Object.keys(input).sort().join(',')!=='path,version'||input.version!==version)
    throw Error('Private visual staging version mismatch');
   const path=input.path;
   if(typeof path!=='string'||(path!==ADMIN&&!BUNDLE.test(path))||!Object.hasOwn(assets,path))
    throw Error('Private visual asset outside scope');
   const [type,base64]=assets[path];
   const bytes=Uint8Array.from(atob(base64),character=>character.charCodeAt(0));
   if(bytes.length>2_000_000) throw Error('Private visual asset exceeds size budget');
   return new Response(bytes,{headers:{'content-type':type,'cache-control':'no-store',
    'x-content-type-options':'nosniff','x-alpha-visual-version':version}});
  }
 };
}
