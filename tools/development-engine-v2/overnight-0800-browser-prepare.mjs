import {execFileSync} from 'node:child_process';
import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {prepareOvernight0800Candidate} from './trusted-runtime/overnight-0800-candidate.mjs';
import {verifyPublishedOvernight0800} from './trusted-runtime/overnight-0800-signer-readback.mjs';
import {overnight0800Envelope,overnight0800Registration,validateOvernight0800Envelope}
 from './trusted-runtime/overnight-0800-browser-receipt.mjs';

const [mode,checkout,requestPath]=process.argv.slice(2);
if(!['accept-request','review-only'].includes(mode)||!checkout||
   (mode==='accept-request')!==Boolean(requestPath))
 throw Error('Expected exact candidate request or isolated review mode');
const root=resolve(checkout);
const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8'}).trim();
const registration=overnight0800Registration;
if(git('rev-parse','HEAD')!==registration.sourceCommit||git('status','--porcelain'))
 throw Error('An unmodified approved source checkout is required');
const [path]=registration.allowedPaths;
const file=join(root,path);
const files={[path]:await readFile(file,'utf8')};
const now=Date.now();
const grant=await verifyPublishedOvernight0800({registered:registration,readClock:()=>now});
const envelope=mode==='accept-request'
 ? JSON.parse(await readFile(requestPath,'utf8'))
 : overnight0800Envelope(await prepareOvernight0800Candidate({registration,grant,files,now}));
const exact=await validateOvernight0800Envelope({envelope,registration,grant,files,now});
await writeFile(file,exact.candidate[path]);
if(git('diff','--name-only')!==path)throw Error('Unexpected overnight candidate files');
git('diff','--check');
console.log(JSON.stringify({batchId:'0800',assignmentId:'8018',base:exact.base,digest:exact.digest,
 mode,stageDeploymentVerified:false}));
