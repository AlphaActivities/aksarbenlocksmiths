// Assignment 8019: isolated, private staging evidence acceptance.
// This module never launches a browser, accesses the network, writes customer data,
// creates a public URL or executes an approved engineering assignment.
import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,relative,dirname,sep} from 'node:path';

import {assignmentEvidencePrefix} from './assignment-evidence-storage-keys.mjs';

export const ASSIGNMENT_ID='8019';
export const VIEWPORTS=Object.freeze([390,820,1440]);
export const EVIDENCE_KIND='PRIVATE_STAGING_BEFORE_AFTER';

function safeHex(value,length=64){return typeof value==='string'&&new RegExp('^[a-f0-9]{'+length+'}$').test(value)}
function inside(root,path){
 const diff=relative(root,path);
 return diff!==''&&!diff.startsWith('..'+sep)&&diff!=='..'&&!diff.startsWith(sep)&&!diff.includes('..'+sep);
}
function object(value){return value!==null&&typeof value==='object'&&!Array.isArray(value)}
const keys=Object.freeze(['assignmentId','kind','candidateSha','stagingCommit','stagingVersion','browserRunId','stagingRunId','visualEvidenceDigest','source','captures']);
export function validateAssignmentEvidenceManifest(raw, assignmentId){
 assignmentEvidencePrefix(assignmentId);
 if(!object(raw)||Object.keys(raw).some(key=>!keys.includes(key)))throw Error('Unknown evidence manifest property');
 if(raw.assignmentId!==assignmentId||raw.kind!==EVIDENCE_KIND||raw.source!=='private_staging_access_verified')throw Error('Incorrect assignment or source');
 if(!safeHex(raw.candidateSha,40)||!safeHex(raw.stagingCommit,40)||!safeHex(raw.visualEvidenceDigest))throw Error('Unverified candidate or visual digest');
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(raw.stagingVersion||''))throw Error('Invalid staging version');
 for(const id of [raw.browserRunId,raw.stagingRunId])if(!Number.isSafeInteger(id)||id<1)throw Error('Unverified GitHub run');
 if(!Array.isArray(raw.captures)||raw.captures.length!==VIEWPORTS.length*2)throw Error('Missing before and after captures');
 const set=new Set();
 for(const item of raw.captures){
  if(!object(item)||Object.keys(item).some(key=>!['viewport','phase','filename','sha256','bytes','mime','private'].includes(key)))throw Error('Malformed capture');
  if(!VIEWPORTS.includes(item.viewport)||!['before','after'].includes(item.phase))throw Error('Unknown capture width or phase');
  const index=item.viewport+':'+item.phase;if(set.has(index))throw Error('Duplicate capture');
  set.add(index);
  if(item.filename!==assignmentId+'-'+item.phase+'-'+item.viewport+'.png'||!safeHex(item.sha256)||!Number.isSafeInteger(item.bytes)||item.bytes<100||item.bytes>15_000_000||item.mime!=='image/png'||item.private!==true)throw Error('Capture metadata is unsafe');
 }
 for(const width of VIEWPORTS)for(const phase of ['before','after'])if(!set.has(width+':'+phase))throw Error('Capture pair incomplete');
 return Object.freeze({assignmentId,kind:EVIDENCE_KIND,source:raw.source,candidateSha:raw.candidateSha,stagingCommit:raw.stagingCommit,stagingVersion:raw.stagingVersion,browserRunId:raw.browserRunId,stagingRunId:raw.stagingRunId,visualEvidenceDigest:raw.visualEvidenceDigest,captures:raw.captures.map(c=>Object.freeze({...c}))});
}
export function validate8019Manifest(raw){
 return validateAssignmentEvidenceManifest(raw, ASSIGNMENT_ID);
}
export function verify8019ExecutionAuthorization(authorization,{now=new Date()}={}){
 // The review code is deliberately not the independent Ed25519 signer.
 // Require fresh offline proof from that signer before any runner may consume evidence.
 if(!object(authorization)||authorization.assignmentId!==ASSIGNMENT_ID||authorization.approved!==true||
     authorization.productionAllowed!==false||authorization.customerDataAccess!==false||
     authorization.additionalSpendCents!==0||!safeHex(authorization.manifestDigest)||
     !safeHex(authorization.grantId)||!safeHex(authorization.signature,128)||
     authorization.issuer!=='alpha-v2-independent-signer'||
     typeof authorization.expiresAt!=='string'||!Number.isFinite(Date.parse(authorization.expiresAt))||
     new Date(authorization.expiresAt)<=now||!Array.isArray(authorization.allowedFiles)||
     authorization.allowedFiles.length!==2)throw Error('8019 independent authorization missing or invalid');
 const expected=[
  'tools/development-engine-v2/overnight-8019-evidence-capture.mjs',
  'tools/development-engine-v2/overnight-8019-evidence-capture.test.mjs'
 ];
 if(expected.some(path=>!authorization.allowedFiles.includes(path))||authorization.allowedFiles.some(path=>!expected.includes(path)))throw Error('8019 file scope outside proposal');
 // Shape checking is NOT cryptographic verification. The independent signing
 // workflow must verify Ed25519 signature, revocations and digest separately.
 return Object.freeze({requiresIndependentCryptographicVerification:true,assignmentId:ASSIGNMENT_ID,allowedFiles:expected});
}
export async function verifyAssignmentEvidenceCaptures(manifest,sourceDirectory,assignmentId,{read=readFile}={}){
 const accepted=validateAssignmentEvidenceManifest(manifest, assignmentId);
 const root=resolve(sourceDirectory);
 const verified=[];
 for(const item of accepted.captures){
  const filename=resolve(root,item.filename);
  if(!inside(root,filename))throw Error('Screenshot escaped private artifact directory');
  const bytes=await read(filename);
  if(!(bytes instanceof Uint8Array)||bytes.length!==item.bytes||bytes.length<24)throw Error('Capture byte length mismatch');
  const isPng=[137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n);
  if(!isPng)throw Error('Capture is not PNG');
  const width=bytes.readUInt32BE?bytes.readUInt32BE(16):new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(16,false);
  if(width!==item.viewport)throw Error('Capture screenshot viewport differs from manifest');
  const sha256=createHash('sha256').update(bytes).digest('hex');
  if(sha256!==item.sha256)throw Error('Capture hash mismatch');
  verified.push(Object.freeze({viewport:item.viewport,phase:item.phase,sha256,bytes:item.bytes,filename:item.filename,private:true}));
 }
 return Object.freeze({assignmentId,kind:EVIDENCE_KIND,verified:true,productionAllowed:false,imagesPubliclyPublished:false,captures:verified});
}
export async function verify8019Captures(manifest, sourceDirectory, options){
 return verifyAssignmentEvidenceCaptures(manifest, sourceDirectory, ASSIGNMENT_ID, options);
}
export async function create8019PrivateReceipt(manifest,sourceDirectory,outputFile){
 // Retain only allowlisted proof and no raw authenticated browser data.
 const verification=await verify8019Captures(manifest,sourceDirectory);
 const output=resolve(outputFile),root=resolve(sourceDirectory);
 if(!inside(root,output))throw Error('Receipt must stay inside private evidence directory');
 await mkdir(dirname(output),{recursive:true});
 const body=JSON.stringify({...verification,recordedAt:null,timestampSource:'not_recorded_by_this_validator'},null,2)+'\n';
 await writeFile(output,body,{flag:'wx',mode:0o600});
 return verification;
}
