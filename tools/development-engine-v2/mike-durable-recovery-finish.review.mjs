// Review-only completion orchestrator, never a live Cloudflare or SQL entrypoint.
// The caller must be the independently approved private staging runner.
// No proof or receipt may be manufactured solely from a claim row.
import {makeMikeSixScreenshotVerifier} from './mike-six-screenshot-proof.review.mjs';
const receiptKey='alpha-v2/private-evidence/8019/receipt.json';
const sha64=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const uuid=s=>typeof s==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(s);
const toHex=bytes=>Array.from(bytes,v=>v.toString(16).padStart(2,'0')).join('');
function equals(a,b){
 if(!(a instanceof Uint8Array)||!(b instanceof Uint8Array)||a.length!==b.length)return false;
 let bad=0;
 for(let i=0;i<a.length;i++)bad|=a[i]^b[i];
 return bad===0;
}
export function makeMikeDurableRecoveryFinisher(deps){
 for(const name of ['verifyAuthorization','putReceiptIfAbsent','readReceipt','finish','verifyCompletion'])
  if(typeof deps?.[name]!=='function')throw Error('Missing private completion capability '+name);
 const verifySix=makeMikeSixScreenshotVerifier({
  storage:deps.storage,authenticateCapture:deps.authenticateCapture,
  decodePng:deps.decodePng
 });
 return async input=>{
  if(input?.assignmentId!=='8019'||!sha64(input.grantDigest)||
     input.instanceId!=='alpha-v2-recovery-8019-'+input.grantDigest||
     !uuid(input.lease))throw Error('Invalid recovery completion identity');
  await deps.verifyAuthorization(input);
  const proof=await verifySix(input);
  if(proof?.status!=='verified'||proof.assignmentId!=='8019'||
     proof.grantDigest!==input.grantDigest||!sha64(proof.evidenceDigest)||
     proof.captures?.length!==6)throw Error('Six screenshot proof missing');
  const receipt=Object.freeze({
   version:1,assignmentId:'8019',instanceId:input.instanceId,
   grantDigest:input.grantDigest,visualEvidenceDigest:proof.evidenceDigest,
   screenshots:proof.captures.map(({phase,viewport,objectKey,sha256})=>
     Object.freeze({phase,viewport,objectKey,sha256}))
  });
  const bytes=new TextEncoder().encode(JSON.stringify(receipt));
  const receiptDigest=toHex(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)));
  await deps.verifyAuthorization(input);
  // This port MUST be create-only, never overwrite. An existing differing
  // receipt is a hard conflict. The subsequent independent read checks bytes.
  const written=await deps.putReceiptIfAbsent(receiptKey,bytes,receiptDigest);
  if(written?.objectKey!==receiptKey||written?.sha256!==receiptDigest||
     typeof written.created!=='boolean')throw Error('Immutable receipt store rejected');
  const stored=await deps.readReceipt(receiptKey);
  if(!equals(stored,bytes))throw Error('Persisted private receipt mismatch');
  // A grant that expired while the receipt was stored must not commit SQL.
  // The restricted caller must recheck the protected signer immediately
  // before the final completion and cannot rely on the original plan result.
  await deps.verifyAuthorization(input);
  const committed=await deps.finish({
   assignmentId:'8019',instanceId:input.instanceId,grantDigest:input.grantDigest,
   lease:input.lease,digest:proof.evidenceDigest,objectKey:receiptKey
  });
  if(committed?.assignmentId!=='8019'||committed.status!=='verified'||
     committed.visualEvidenceDigest!==proof.evidenceDigest)
    throw Error('Database completion confirmation failed');
  const independent=await deps.verifyCompletion({
   assignmentId:'8019',instanceId:input.instanceId,grantDigest:input.grantDigest
  });
  if(independent?.status!=='verified'||independent.assignmentId!=='8019'||
     independent.instanceId!==input.instanceId||
     independent.grantDigest!==input.grantDigest||
     independent.visualEvidenceDigest!==proof.evidenceDigest)
    throw Error('Independent durable completion proof required');
  await deps.verifyAuthorization(input);
  return Object.freeze({
   status:'verified',assignmentId:'8019',instanceId:input.instanceId,
   grantDigest:input.grantDigest,visualEvidenceDigest:proof.evidenceDigest,
   receiptObjectKey:receiptKey,receiptSha256:receiptDigest,
   screenshotCount:6
  });
 };
}
