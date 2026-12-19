// Review only: immutable GitHub source for the independently protected
// Mike signer artifacts. No API mutation, signing or workflow dispatch.
const repo='AlphaActivities/alpha-v2-independent-signer';
const api='https://api.github.com/repos/'+repo;
const artifactPath='policies/mike-staging-evidence-v1.signed.json';
const revocationPath='policies/revocations.json';
function validHead(s){return typeof s==='string'&&/^[a-f0-9]{40}$/.test(s);}
function decodeContent(body){
 if(body?.encoding!=='base64'||typeof body.content!=='string'||body.content.length>18000)
   throw Error('Invalid GitHub signer content response');
 const encoded=body.content.replace(/\\s+/g,'');
 if(encoded.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))
   throw Error('Invalid GitHub signer base64');
 const raw=Uint8Array.from(atob(encoded),x=>x.charCodeAt(0));
 if(raw.byteLength>13000)throw Error('Oversized protected signer document');
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));
}
export function makeMikeProtectedSignerReaders({fetchAuthenticated}){
 if(typeof fetchAuthenticated!=='function')throw Error('Authenticated GitHub reader required');
 async function get(path){
  const response=await fetchAuthenticated(api+path,{
   method:'GET',
   headers:{'Accept':'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28',
    'Cache-Control':'no-store'}
  });
  if(!response||response.ok!==true)throw Error('Protected signer GitHub read unavailable');
  return response.json();
 }
 async function readSignerHead(){
  const body=await get('/git/ref/heads/main');
  const sha=body?.object?.sha;
  if(body?.ref!=='refs/heads/main'||body?.object?.type!=='commit'||!validHead(sha))
    throw Error('Unexpected protected signer head');
  return sha;
 }
 async function contentAt(path,commit){
  if(!validHead(commit))throw Error('Untrusted protected signer revision');
  const body=await get('/contents/'+path+'?ref='+commit);
  if(body?.path!==path||body?.type!=='file')throw Error('Unexpected protected signer path');
  return decodeContent(body);
 }
 return Object.freeze({
  readSignerHead,
  readPublishedAt:commit=>contentAt(artifactPath,commit),
  readRevocationsAt:commit=>contentAt(revocationPath,commit)
 });
}
