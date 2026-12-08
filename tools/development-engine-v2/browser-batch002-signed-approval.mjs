import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {verifyStandingDevelopmentAuthorization} from './standing-development-policy.mjs';
import {validateDynamicEnvelope} from './trusted-runtime/dynamic-ci-adapter.mjs';

const ROOT='https://raw.githubusercontent.com/AlphaActivities/alpha-v2-independent-signer/main/policies/';
const FILES=new Set(['mike-private-visual-v2.signed.json','revocations.json']);
const SHA=/^[a-f0-9]{40}$/;
const canonical=x=>Array.isArray(x)?x.map(canonical):
 x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
async function readRegistry(name,fetcher=fetch){
 if(!FILES.has(name))throw Error('Invalid independent standing registry file');
 const r=await fetcher(ROOT+name,{redirect:'error',signal:AbortSignal.timeout(10000),cache:'no-store'});
 if(r?.status!==200||r.ok!==true)throw Error('Protected signer registry unavailable');
 const raw=await r.text();
 if(raw.length>16000)throw Error('Signed registry response too large');
 try{return JSON.parse(raw)}catch{throw Error('Invalid signed registry response')}
}
export async function verifyBatch002BrowserRequest({candidate,publicKey,read=readRegistry,now=new Date()}){
 const manifest=candidate?.standingManifest;
 if(!manifest||candidate?.batchId!=='002'||candidate?.position!==1||
  manifest.batchId!=='002'||manifest.tasks?.length!==1||
  !['scoped-ai-multi','approved-edits'].includes(manifest.tasks[0]?.execution?.mode)||
  !SHA.test(manifest.tasks[0].execution.base??'')||
  manifest.tasks[0].execution.base!==candidate.base)
  throw Error('Batch 002 exact private staging plan missing');
 if(typeof read!=='function'||!publicKey)throw Error('Pinned independent signature reader unavailable');
 const [entry,ledger]=await Promise.all([
  read('mike-private-visual-v2.signed.json'),read('revocations.json')
 ]);
 verifyStandingDevelopmentAuthorization({entry,publicKey,ledger,manifest,now});
 await validateDynamicEnvelope(candidate,manifest);
 return {manifest,base:manifest.tasks[0].execution.base};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [mode,input,output]=process.argv.slice(2);
 if(!['source','recheck'].includes(mode)||!input||!output)
  throw Error('Only protected Batch 002 browser source and recheck commands supported');
 const candidate=JSON.parse(await readFile(resolve(input),'utf8'));
 const publicKey=process.env.ALPHA_BATCH002_PUBLIC_KEY;
 const proof=await verifyBatch002BrowserRequest({candidate,publicKey});
 if(mode==='source'){
  await writeFile(resolve(output),JSON.stringify(proof.manifest)+'\n',{flag:'wx'});
 }else{
  const earlier=JSON.parse(await readFile(resolve(output),'utf8'));
  if(JSON.stringify(canonical(earlier))!==JSON.stringify(canonical(proof.manifest)))
   throw Error('Pinned signed browser acceptance manifest changed');
 }
 process.stdout.write(proof.base+'\n');
}
