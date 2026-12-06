import {createHash} from 'node:crypto';
import {verifyStandingAuthorization,PERMANENT_SIGNER_FINGERPRINT} from '../standing-preview-policy.mjs';

// Transport-independent standing preview activation.
// No self-authorization: trusted ports MUST read the signed grant and current
// revocations from the independent signer, and use an atomic, immutable DB insert.
// This module neither touches production nor contains signing credentials.
export async function activateStandingPreview({manifest,publicKey,ports,now=new Date(),expectedFingerprint=PERMANENT_SIGNER_FINGERPRINT}){
 const methods=['readSignedGrant','readRevocations','readSourceAtCommit','registerManifest','dispatchWorkflow'];
 if(!ports||methods.some(name=>typeof ports[name]!=='function')||!publicKey)throw Error('Trusted standing activation ports required');
 // The revocation ledger is read fresh on every activation. Failure is fatal.
 const [entry,ledger]=await Promise.all([ports.readSignedGrant(),ports.readRevocations()]);
 verifyStandingAuthorization({entry,publicKey,revocationLedger:ledger,manifest,now,expectedFingerprint});
 const seen=new Set();
 for(const task of manifest.tasks){
  const plan=task.execution;
  const targets=plan.mode==='scoped-ai-multi'?plan.targets.map(t=>({path:t.path,anchor:t.anchor})):plan.edits.map(e=>({path:e.path,anchor:e.before}));
  for(const target of targets){
   const key=plan.base+':'+target.path;
   let source=seen.has(key)?null:await ports.readSourceAtCommit({path:target.path,commit:plan.base});
   if(source!==null){
    if(typeof source!=='string'||source.length>64000)throw Error('Standing source invalid');
    seen.add(key);
   }
   // Sources are reused only within the same task to avoid hidden cross-task drift.
   if(source===null)source=await ports.readSourceAtCommit({path:target.path,commit:plan.base});
   const first=source.indexOf(target.anchor);
   if(first<0||source.indexOf(target.anchor,first+1)>=0)throw Error('Standing source anchor missing or ambiguous');
  }
 }
 const manifestHash=createHash('sha256').update(JSON.stringify(manifest),'utf8').digest('hex');
 // registerManifest must refuse duplicate IDs with different hashes and provision
 // the exact task rows atomically in the existing private engine_v2 schema.
 const receipt=await ports.registerManifest({manifest,manifestHash,grantId:entry.grant.grantId});
 if(receipt?.batchId!==manifest.batchId||receipt.manifestHash!==manifestHash||receipt.status!=='registered')throw Error('Standing registration not verified');
 // The Cloudflare endpoint must be private. Production publishing is not an
 // available capability of this gateway.
 const instanceId='alpha-v2-activation-'+manifest.batchId+'-v1';
 const dispatched=await ports.dispatchWorkflow({instanceId,manifest,manifestHash});
 if(dispatched?.instanceId!==instanceId||dispatched?.status!=='created')throw Error('Standing dispatch not verified');
 return {status:'submitted',batchId:manifest.batchId,instanceId,manifestHash,grantId:entry.grant.grantId,productionAllowed:false};
}
