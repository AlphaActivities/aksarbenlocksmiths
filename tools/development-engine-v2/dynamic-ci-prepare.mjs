import {assertMultiCandidate,validateMultiPlan} from './approved-ai-multi.mjs';
import {assertAssignment011Candidate} from './assignment011-scope.mjs';
import {approvedPatchForTask, assertApprovedPatchCandidate} from './approved-patch.mjs';
import {approvedAnchorForTask,assertScopedAnchorCandidate} from './approved-ai-anchor.mjs';
import {execFileSync} from 'node:child_process';
import {lstat,readFile,writeFile,realpath} from 'node:fs/promises';
import {resolve,join,sep} from 'node:path';
import {validateDynamicEnvelope} from './trusted-runtime/dynamic-ci-adapter.mjs';
const [requestPath,approvalPath,appPath]=process.argv.slice(2);
const app=await realpath(resolve(appPath));
const approved=JSON.parse(await readFile(approvalPath,'utf8'));
const envelope=await validateDynamicEnvelope(JSON.parse(await readFile(requestPath,'utf8')),approved);
const git=(...args)=>execFileSync('git',args,{cwd:app,encoding:'utf8'}).trim();
if(git('rev-parse','HEAD')!==envelope.base||git('status','--porcelain'))throw Error('Unclean or incorrect source');
const plan=approved.tasks[envelope.position-1]?.execution;
if(plan?.mode==='scoped-ai-multi'){
 validateMultiPlan(plan);
 const files=Object.fromEntries(await Promise.all(plan.targets.map(async ({path})=>[path,await readFile(join(app,path),'utf8')])));
 assertMultiCandidate({plan,base:envelope.base,files,candidate:envelope.files});
}else if(approvedPatchForTask(approved,envelope.position)){
 const files=Object.fromEntries(await Promise.all(Object.keys(envelope.files).map(async path=>[path,await readFile(join(app,path),'utf8')])));
 assertApprovedPatchCandidate({approved,position:envelope.position,base:envelope.base,files,candidate:envelope.files});
}else if(approvedAnchorForTask(approved,envelope.position)){
 const files=Object.fromEntries(await Promise.all(Object.keys(envelope.files).map(async path=>[path,await readFile(join(app,path),'utf8')])));
 assertScopedAnchorCandidate({approved,position:envelope.position,base:envelope.base,files,candidate:envelope.files});
}else if(approved.batchId==='903'){
 const path='src/admin/Settings.tsx';
 if(envelope.base!=='8933908a8e6e7e72982985b4efb07d1fb1842eaf'||![1,2].includes(envelope.position)||Object.keys(envelope.files).join(',')!==path||envelope.files[path]!==await readFile(join(app,path),'utf8')+'\n// Alpha V2 isolated sequential validation 903 position '+envelope.position+'.\n')throw Error('Batch 903 exact comment scope rejected');
}else if(approved.batchId==='902'){
 const path='src/admin/Settings.tsx';
 if(envelope.base!=='8933908a8e6e7e72982985b4efb07d1fb1842eaf'||Object.keys(envelope.files).join(',')!==path||envelope.files[path]!==await readFile(join(app,path),'utf8')+'\n// Alpha V2 staging validation 902.\n')throw Error('Batch 902 exact comment scope rejected');
}else if(['900','901','011'].includes(approved.batchId)) assertAssignment011Candidate({base:envelope.base,expectedBase:'6a0fd394602146f3de79e955143d5b39c0c14a5b',candidate:envelope.files});
else throw Error('Unapproved candidate without an execution plan');
for(const [path,content] of Object.entries(envelope.files)){
 const target=join(app,path);
 if(!(await lstat(target)).isFile()||await realpath(target)!==target||!target.startsWith(app+sep))throw Error('Unsafe candidate target');
 if(path.endsWith('.css')){
  const colors=s=>new Set(s.match(/#[0-9a-f]{3,8}\b|(?:rgb|hsl)a?\([^)]*\)/gi)??[]);
  const before=colors(await readFile(target,'utf8'));
  // The independently signed Mike entrance grant permits only Missy's red count
  // and the existing dark pill treatment. Other new colors remain forbidden.
  const standingEntrance=Boolean(envelope.standingManifest)&&approved.client==='mike'&&
    approved.tasks[envelope.position-1]?.execution?.mode==='scoped-ai-multi'&&
    path==='src/admin/admin.css';
  const approvedNewColors=standingEntrance?new Set(['#a92f30','#17233a']):new Set();
  for(const color of colors(content))if(!before.has(color)&&!approvedNewColors.has(color.toLowerCase()))throw Error('New palette value');
 }
 await writeFile(target,content);
}
const changed=git('diff','--name-only').split('\n').filter(Boolean);
if(!changed.length||changed.some(p=>!Object.hasOwn(envelope.files,p)))throw Error('Unexpected candidate changes');
