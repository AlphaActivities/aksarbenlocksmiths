// A private named Worker binding represents the browser's read capability.
// The caller has no public URL, Cloudflare API credential or CRM authority.
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const SHA=/^[a-f0-9]{40}$/;

export function makeOvernight0800DeploymentReader({binding,readStagingReceipt}) {
 if(typeof binding?.readIdentity!=='function'||typeof binding?.readAsset!=='function'||
    typeof readStagingReceipt!=='function')throw Error('Trusted staging read capability unavailable');
 return async commit=>{
  if(!SHA.test(commit??''))throw Error('Invalid staging commit');
  const receipt=await readStagingReceipt(commit);
  if(receipt?.state!=='verified'||receipt.sha!==commit||!UUID.test(receipt.version??'')||
     !Number.isSafeInteger(receipt.runId)||receipt.runId<1)
   throw Error('Independent staging deployment receipt unavailable');
  const version=receipt.version;
  const verifyVersion=async()=>{
   const identity=await binding.readIdentity();
   if(identity?.scope!=='private-admin-visual-assets'||identity.version!==version)
    throw Error('Active staging Worker differs from verified deployment');
  };
  await verifyVersion();
  return Object.freeze({receipt,verifyVersion,readAsset:async path=>{
   if(path!=='/admin/index.html'&&
      (typeof path!=='string'||!/^\/assets\/[A-Za-z0-9_-]{1,120}\.(css|js)$/.test(path)))
    throw Error('Requested staging asset outside read scope');
   const response=await binding.readAsset({path,version});
   const type=response?.headers?.get('content-type');
   const expected=path.endsWith('.html')?'text/html':path.endsWith('.css')?'text/css':'application/javascript';
   if(response?.status!==200||response.headers.get('x-alpha-visual-version')!==version||
      type?.split(';')[0]!==expected)
    throw Error('Private staging asset identity mismatch');
   const data=new Uint8Array(await response.arrayBuffer());
   if(!data.length||data.length>2_000_000)throw Error('Private staging asset size invalid');
   return {body:data,type};
  }});
 };
}
