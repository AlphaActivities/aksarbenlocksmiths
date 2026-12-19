// Read-only Mike 8019 recovery preflight. This never uploads, writes SQL,
// launches a Worker, creates an execution or changes existing evidence.
// An independently authenticated original screenshot hash is required.
// Storage object existence, user-controlled hashes and file metadata alone
// do not authenticate the existing screenshot.
import {restoreMikeCheckpoint} from './mike-recovery-checkpoint.review.mjs';
import {decodeMikePngPixels} from './mike-png-pixels.review.mjs';
const originalCommit='5881856e33b53e849c36d0ba1b9c598ed49f4388';
const originalVersion='299e989c-7101-4cc1-821a-489c1d0f9954';
const checksumHeaderBytes=64;
const originalEnvelopeBytes=146773;
const originalPngBytes=originalEnvelopeBytes-checksumHeaderBytes;
const originalKey='before/'+originalCommit+'/'+originalVersion+'/390.png';
export function makeMikeOriginalEvidenceGate({readAuthenticatedCheckpoint,
  authenticateCheckpoint,storage}){
 if(typeof readAuthenticatedCheckpoint!=='function' ||
    typeof authenticateCheckpoint!=='function' ||
    typeof storage?.get!=='function')
  throw Error('Independent original 8019 checkpoint capabilities required');
 return async plan=>{
  if(plan?.assignmentId!=='8019'||! /[a-f0-9]{64}/.test(plan.originalManifest??'')||
     plan.originalManifest?.length!==64||
     plan.originalInstance!=='alpha-v2-8019-'+plan.originalManifest||
     !/^[a-f0-9]{64}$/.test(plan.grantDigest??''))
   throw Error('Untrusted original 8019 preflight identity');
  const identity=Object.freeze({
   assignmentId:'8019',manifestDigest:plan.originalManifest,
   commit:originalCommit,version:originalVersion,viewport:390
  });
  const checkpoint=Object.freeze({...await readAuthenticatedCheckpoint(identity)});
  if(checkpoint?.objectKey!==originalKey||checkpoint?.phase!=='before'||
     !/^[a-f0-9]{64}$/.test(checkpoint?.sha256??''))
   throw Error('Original authenticated checkpoint unavailable');
  const verified=await restoreMikeCheckpoint({
   identity,checkpoint,
   verifyMetadata:(metadata,scope)=>authenticateCheckpoint(metadata,scope),
   readObject:async key=>{
    if(key!==originalKey)throw Error('Original private image path differs');
    const obj=await storage.get(key);
    if(!obj||typeof obj.arrayBuffer!=='function')
     throw Error('Original private screenshot unavailable');
    const downloaded=await obj.arrayBuffer();
    if(!(downloaded instanceof ArrayBuffer) || downloaded.byteLength!==originalEnvelopeBytes)
     throw Error('Original screenshot envelope byte count differs');
    // Snapshot the downloaded envelope, including when a provider reuses a buffer.
    const envelope=new Uint8Array(downloaded).slice();
    const embeddedDigest=new TextDecoder('utf-8',{fatal:true}).decode(
     envelope.subarray(0,checksumHeaderBytes));
    if(!/^[a-f0-9]{64}$/.test(embeddedDigest)||embeddedDigest!==checkpoint.sha256)
     throw Error('Original screenshot header differs from authenticated digest');
    // restoreMikeCheckpoint independently hashes and checks the PNG payload.
    return envelope.subarray(checksumHeaderBytes);
   }
  });
  const pixels=await decodeMikePngPixels(verified.bytes);
  if(pixels.width!==390||pixels.height!==1000||pixels.complete!==true||
     !/^[a-f0-9]{64}$/.test(pixels.pixelDigest??''))
   throw Error('Original screenshot pixel decode failed');
  return Object.freeze({status:'verified',assignmentId:'8019',
   objectKey:originalKey,sha256:verified.sha256,
   pixelDigest:pixels.pixelDigest,bytes:originalPngBytes,envelopeBytes:originalEnvelopeBytes});
 };
}
