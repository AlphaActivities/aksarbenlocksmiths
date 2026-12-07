// Read-only registry and candidate authorization contract. Does not deploy.
import {checkGeneralPreviewGrant,verifyGeneralPreviewAuthorization,evaluateGeneralPreviewCandidate} from './general-preview-candidate.mjs';
const EXPECTED=['mike','missy','juan','darcy'];
const SHA=/^[a-f0-9]{40}$/;
const REPO=/^AlphaActivities\/[A-Za-z0-9_.-]{1,80}$/;
export function validateClientTargets(catalog){
 if(catalog?.version!==1||!Array.isArray(catalog.clients)||catalog.clients.length!==4||
    EXPECTED.some(id=>!catalog.clients.some(c=>c.id===id))||
    catalog.security?.perClientSignatureRequired!==true||
    catalog.security?.noProduction!==true||catalog.security?.noCustomerDataWrites!==true||
    catalog.security?.additionalSpend!==0||catalog.security?.shareCredentialsAcrossClients!==false)
  throw Error('Four-client isolation catalog rejected');
 const repos=new Set(),workers=new Set();
 for(const t of catalog.clients){
  if(!REPO.test(t.repository??'')||!SHA.test(t.verifiedSourceSha??'')||
     t.previewBranch!=='preview/cloudflare'||!/^[a-z0-9-]{3,80}$/.test(t.cloudflareWorker??'')||
     !t.privatePreviewPath?.startsWith('/')||t.privatePreviewPath.includes('..')||
     repos.has(t.repository)||workers.has(t.cloudflareWorker)||
     !['standing_pilot_only','reference_only_until_signed_grant'].includes(t.status))
    throw Error('Client target requires separate pinned repository and private preview');
  repos.add(t.repository);workers.add(t.cloudflareWorker);
 }
 return true;
}
export function assertClientCandidateScope({targets,clientId,grant,base,now=new Date()}){
 validateClientTargets(targets);
 checkGeneralPreviewGrant(grant,now);
 const t=targets.clients.find(x=>x.id===clientId);
 if(!t||grant.repository!==t.repository||grant.branch!==t.previewBranch||base!==t.verifiedSourceSha)
  throw Error('Per-client signed preview repository, branch or source mismatch');
 return t;
}
export function prepareAuthorizedClientCandidate({targets,clientId,entry,publicKey,revocationLedger,repository,branch,base,sourceSha,baseFiles,changes,now=new Date()}){
 const grant=verifyGeneralPreviewAuthorization({entry,publicKey,revocationLedger,now});
 const t=assertClientCandidateScope({targets,clientId,grant,base,now});
 if(repository!==t.repository||branch!==t.previewBranch)throw Error('Cross-client candidate write rejected');
 return {clientId,worker:t.cloudflareWorker,candidate:evaluateGeneralPreviewCandidate({grant,repository,branch,base,sourceSha,baseFiles,changes,now})};
}
