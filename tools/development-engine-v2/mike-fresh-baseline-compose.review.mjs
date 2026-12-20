// Review-only composition. Trusted ports must be supplied by independently reviewed infrastructure.
import { inspectFreshMikeBaseline } from './mike-fresh-baseline-intake.review.mjs';
import { makeFreshBaselineAttestationVerifier } from './mike-fresh-baseline-attestation.review.mjs';

export function makeFreshBaselineReview({readCapture,readPreviewIdentity,readAttestation, trustedPublicKey,readRevocations,now=Date.now}){
 for(const port of [readCapture,readPreviewIdentity,readAttestation,readRevocations]) if(typeof port!=='function') throw new Error('Missing trusted review port');
 const verify=makeFreshBaselineAttestationVerifier({trustedPublicKey,readRevocations,now});
 return async function review(){
  const inspection=await inspectFreshMikeBaseline({readCapture,readPreviewIdentity});
  const envelope=await readAttestation();
  const result=await verify({inspection,payload:envelope?.payload,signature:envelope?.signature});
  const identity=await readPreviewIdentity();
  if(identity?.commit!==inspection.baselineCommit||identity?.version!==inspection.baselineVersion||identity?.scope!=='mike-private-staging'||identity?.syntheticFixture!==true) throw new Error('Baseline identity changed during authentication');
  return Object.freeze({inspection,attestation:result,executionAuthorized:false,historicalProvenanceVerified:false,independentPolicyApprovalRequired:true});
 };
}
