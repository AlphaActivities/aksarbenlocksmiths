import test from 'node:test';
import assert from 'node:assert/strict';
import {compileObjectiveDraft} from '../objective-planner.mjs';
import {pilotCandidateDigest} from './pilot-ci-adapter.mjs';
import {publishLuxuryStaging} from './luxury-staging.mjs';

const base='a'.repeat(40),treeSha='b'.repeat(40);
const newTree='c'.repeat(40),newCommit='d'.repeat(40);
const main='src/admin/main.tsx',css='src/admin/admin.css';
const source={[main]:'const testedHamburger = true;',[css]:'.testLuxury { color: gold; }'};
const approved=compileObjectiveDraft({
 batchId:'002',client:'mike',
 objective:'Create a premium animated mobile hamburger menu in the private dashboard',
 sourceSha:base,sourceFiles:source,firstAssignmentId:11,
 proposedTasks:[{objective:'Refine the premium hamburger',
  acceptance:'Independent keyboard, iPhone drawer and desktop browser verification',
  targets:[{path:main,anchor:'const testedHamburger = true;',maxReplacementChars:200}]}]
}).manifest;
const candidate={[main]:'const testedHamburger = false;\n// verified private luxury preview'};
function harness({signatureFailure=false,stale=false}={}){
 let head=stale?'e'.repeat(40):base;
 const paths=[],events=[];
 const request=async(path,method='GET',body)=>{
  paths.push({path,method,body});
  if(path.endsWith('/git/ref/heads/preview/cloudflare')&&method==='GET'){
   return {ref:'refs/heads/preview/cloudflare',object:{sha:head}};
  }
  if(path.endsWith('/git/commits/'+base)&&method==='GET')
   return {sha:base,tree:{sha:treeSha}};
  if(path.endsWith('/git/trees')&&method==='POST'){
   assert.deepEqual(body.tree.map(t=>t.path),[main]);
   return {sha:newTree};
  }
  if(path.endsWith('/git/commits')&&method==='POST')
   return {sha:newCommit,tree:{sha:newTree},parents:[{sha:base}]};
  if(path.endsWith('/git/refs/heads/preview/cloudflare')&&method==='PATCH'){
   assert.equal(body.force,false);head=body.sha;return {};
  }
  throw Error('Unexpected GitHub endpoint '+method+' '+path);
 };
 const verifyStanding=async()=>{
  events.push('standing');
  if(signatureFailure)throw Error('Protected signer missing');
 };
 const verifyGuards=async()=>{events.push('guard')};
 const verifyAcceptance=async({position,base:receivedBase,digest,sha})=>{
  events.push('acceptance');assert.equal(receivedBase,base);
  assert.equal(position,1);
  return {state:'passed',receipt:{runId:15,base,digest,position,sha}};
 };
 return {paths,events,request,verifyStanding,verifyGuards,verifyAcceptance};
}
async function call(opts={}){
 const h=harness(opts);
 const digest=await pilotCandidateDigest(candidate);
 const receipt={position:1,base,sha:'f'.repeat(40),runId:15,digest,passed:true};
 return {h,digest,receipt,args:{request:h.request,approved,base,candidate,receipt,
  verifyStanding:h.verifyStanding,verifyGuards:h.verifyGuards,
  verifyAcceptance:h.verifyAcceptance}};
}
test('signed staging moves only existing private preview branch after independent acceptance',async()=>{
 const {h,args,digest}=await call();
 const result=await publishLuxuryStaging(args);
 assert.deepEqual(result,{sha:newCommit,digest});
 assert.deepEqual(h.events,['standing','guard','acceptance','standing','guard','acceptance']);
 assert(h.paths.some(x=>x.method==='PATCH'&&x.path.endsWith('git/refs/heads/preview/cloudflare')));
 assert(!h.paths.some(x=>/heads\/(main|master|production)/.test(x.path)));
});
test('exact owner signed deterministic edit plan may stage, but never touch production',async()=>{
 const {h,args,digest}=await call();
 const deterministic={...approved,tasks:[{...approved.tasks[0],
   execution:{mode:'approved-edits',base,edits:[{path:main,
     before:source[main],after:candidate[main]}]}}]};
 const result=await publishLuxuryStaging({...args,approved:deterministic});
 assert.deepEqual(result,{sha:newCommit,digest});
 assert.deepEqual(h.events,['standing','guard','acceptance','standing','guard','acceptance']);
 assert(!h.paths.some(x=>/heads\/(main|master|production)/.test(x.path)));
});
test('no signature means zero writable GitHub operations',async()=>{
 const {h,args}=await call({signatureFailure:true});
 await assert.rejects(publishLuxuryStaging(args),/Protected signer/);
 assert.equal(h.paths.filter(x=>x.method!=='GET').length,0);
});
test('acceptance disappearing immediately before publish refuses private ref update',async()=>{
 const {h,args}=await call();
 let count=0;args.verifyAcceptance=async input=>{
  count++;
  if(count===2)return {state:'failed'};
  return h.verifyAcceptance(input);
 };
 await assert.rejects(publishLuxuryStaging(args),/final independent acceptance changed/);
 assert(!h.paths.some(x=>x.method==='PATCH'));
});
test('stale private base blocks all candidate publication',async()=>{
 const {h,args}=await call({stale:true});
 await assert.rejects(publishLuxuryStaging(args),/source moved/);
 assert.equal(h.paths.filter(x=>x.method!=='GET').length,0);
});
test('wrong client, batch, production policy or receipt rejects before any writes',async()=>{
 for(const edit of [
  a=>a.approved={...a.approved,batchId:'003'},
  a=>a.approved={...a.approved,client:'juan'},
  a=>a.approved={...a.approved,policy:{...a.approved.policy,productionAllowed:true}},
  a=>a.receipt={...a.receipt,passed:false}
 ]){
  const {h,args}=await call();edit(args);
  await assert.rejects(publishLuxuryStaging(args));
  assert.equal(h.paths.length,0);
 }
});
test('candidate never targets unapproved backend or authentication source',async()=>{
 const {h,args}=await call();
 args.candidate={'netlify/functions/crm.mjs':'const unsafe = true;'};
 await assert.rejects(publishLuxuryStaging(args),/source or file scope/);
 assert.equal(h.paths.length,0);
});
