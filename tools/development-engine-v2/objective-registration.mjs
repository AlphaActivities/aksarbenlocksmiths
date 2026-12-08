import {createHash} from 'node:crypto';
import {validateIntake} from './dynamic-intake.mjs';
import {verifyStandingDevelopmentAuthorization} from './standing-development-policy.mjs';

const canonical=value=>Array.isArray(value)?value.map(canonical):
 (value&&typeof value==='object')?
  Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])])):value;
const encode=value=>JSON.stringify(canonical(value));
const SHA=/^[a-f0-9]{40}$/;

// INTERNAL trusted-runtime operation only. Never expose commitVerifiedPlan
// through an endpoint accepting a caller-supplied proof.
export async function commitVerifiedPlan({proof,manifest,signerCommit,register,readBack}){
 validateIntake(manifest,manifest);
 if(proof?.authorized!==true||proof.batchId!==manifest.batchId||
  proof.taskCount!==manifest.tasks.length||proof.productionAllowed!==false||
  !SHA.test(signerCommit??'')||typeof register!=='function'||typeof readBack!=='function')
  throw Error('Trusted standing registration evidence absent');
 const digest=createHash('sha256').update(encode(manifest)).digest('hex');
 const accepted=await register({batchId:manifest.batchId,manifest,signerCommit,digest});
 if(accepted!==true)throw Error('Authorized registration declined');
 const saved=await readBack(manifest.batchId);
 if(!saved||saved.batchId!==manifest.batchId||saved.approvalCommit!==signerCommit||
  encode(saved.manifest)!==encode(manifest)||!Array.isArray(saved.tasks)||
  saved.tasks.length!==manifest.tasks.length)
  throw Error('Durable registration mismatch');
 for(let i=0;i<manifest.tasks.length;i++){
  const task=saved.tasks[i];
  if(task.position!==i+1||!['queued','blocked','running','verified'].includes(task.status)||
   encode(task.dependencies)!==encode(manifest.tasks[i].dependsOn))
   throw Error('Durable registration task mismatch');
 }
 return {status:'registered',batchId:manifest.batchId,taskCount:manifest.tasks.length,
  manifestDigest:digest,approvalCommit:signerCommit};
}

// This is the only external entrypoint a private Worker may call.
// Read grant, key and ledger independently from trusted sources, never the request body.
export async function registerSignedObjective({manifest,signedGrant,publicKey,ledger,
 signerCommit,register,readBack,now=new Date()}){
 const proof=verifyStandingDevelopmentAuthorization({
  entry:signedGrant,publicKey,ledger,manifest,now
 });
 return commitVerifiedPlan({proof,manifest,signerCommit,register,readBack});
}
