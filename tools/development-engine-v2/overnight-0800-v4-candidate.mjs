import {execFileSync} from 'node:child_process';
import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import registration from './requests/overnight-0800-v4-registration.review.json' with {type:'json'};
import {overnightV4Envelope} from './trusted-runtime/overnight-0800-browser-receipt.mjs';
import {pilotCandidateDigest} from './trusted-runtime/pilot-ci-adapter.mjs';

const [mode,directory,file]=process.argv.slice(2);
if(!['prepare-rehearsal','test-request'].includes(mode)||!directory||!file)
 throw Error('Expected isolated rehearsal or exact candidate request');
const root=resolve(directory);
const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8'}).trim();
if(git('rev-parse','HEAD')!==registration.sourceCommit||git('status','--porcelain'))
 throw Error('Clean verified v4 staging base required');
const [{path,before,after}]=registration.execution.edits;
const source=await readFile(join(root,path),'utf8');
if(source.split(before).length!==2||source.includes(after))throw Error('Approved CSS anchor is not unique');
const candidate={[path]:source.replace(before,()=>after)};
const digest=await pilotCandidateDigest(candidate);
const envelope=overnightV4Envelope({candidate,digest,base:registration.sourceCommit});
if(mode==='prepare-rehearsal'){
 await writeFile(file,JSON.stringify(envelope)+'\n',{flag:'wx'});
}else{
 if(!isDeepStrictEqual(JSON.parse(await readFile(file,'utf8')),envelope))
  throw Error('Independent v4 candidate does not match the approved edit');
 await writeFile(join(root,path),candidate[path]);
 if(git('diff','--name-only')!==path)throw Error('Candidate is outside the exact v4 path');
 git('diff','--check');
}
console.log(JSON.stringify({base:envelope.base,digest,mode,stagingDeployment:false}));
