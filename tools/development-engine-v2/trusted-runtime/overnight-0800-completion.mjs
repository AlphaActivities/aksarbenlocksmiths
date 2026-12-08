// Runs only with trusted, independent acceptance and storage ports.
const BATCH='0800';
const ASSIGNMENT='8018';
const BASE='61a05e351c739933f35bf91bd21533b20cedf89f';
const SHA=/^[0-9a-f]{40}$/;
const DIGEST=/^[0-9a-f]{64}$/;
const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const runId=value=>Number.isSafeInteger(value)&&value>0;
const exactWidths=widths=>Array.isArray(widths)&&widths.length===3&&
 widths[0]===390&&widths[1]===820&&widths[2]===1440;

export async function finishVerifiedOvernight0800({claim,candidate,stagingCommit,ports}={}) {
 if(claim?.batchId!==BATCH||claim.assignmentId!==ASSIGNMENT||claim.position!==1||
    !UUID.test(claim.lease??'')||!DIGEST.test(claim.manifestDigest??'')||
    !Number.isSafeInteger(claim.revision)||claim.revision<1||
    candidate?.base!==BASE||!SHA.test(candidate.sha??'')||
    !DIGEST.test(candidate.digest??'')||!SHA.test(stagingCommit??'')||stagingCommit===BASE||
    !ports||['readCandidateAcceptance','readStagingReceipt','readAuthenticatedStagingAcceptance',
      'verifyCurrentGrant','readClock','finishExpected'].some(port=>typeof ports[port]!=='function'))
  throw Error('Untrusted overnight completion scope');
 const browser=await ports.readCandidateAcceptance({sha:candidate.sha});
 if(browser?.passed!==true||browser.sha!==candidate.sha||browser.base!==BASE||
    browser.digest!==candidate.digest||browser.position!==1||!runId(browser.runId))
  throw Error('Independent candidate acceptance does not match');
 const staging=await ports.readStagingReceipt(stagingCommit);
 if(staging?.state!=='verified'||staging.sha!==stagingCommit||
    !UUID.test(staging.version??'')||!runId(staging.runId))
  throw Error('Private staging deployment receipt does not match');
 const live=await ports.readAuthenticatedStagingAcceptance({commit:stagingCommit,version:staging.version});
 if(live?.passed!==true||live.ownerAuthenticated!==true||live.assignmentId!==ASSIGNMENT||
    live.commit!==stagingCommit||live.version!==staging.version||
    live.candidateDigest!==candidate.digest||!exactWidths(live.widths)||
    !DIGEST.test(live.evidenceDigest??''))
  throw Error('Authenticated staging browser acceptance does not match');
 const grant=await ports.verifyCurrentGrant({batchId:BATCH,manifestDigest:claim.manifestDigest});
 const now=await ports.readClock();
 if(!Number.isFinite(now)||grant?.verified!==true||grant.revoked!==false||grant.batchId!==BATCH||
    grant.manifestDigest!==claim.manifestDigest||grant.firstAssignmentId!==8018||
    grant.taskCount!==1||!Number.isFinite(grant.windowStart)||!Number.isFinite(grant.windowEnd)||
    !Number.isFinite(grant.expiresAt)||now<grant.windowStart||now>=grant.windowEnd||
    now>=grant.expiresAt||grant.productionAllowed!==false||grant.additionalSpend!==0)
  throw Error('Current independent authorization does not match');
 const receipt=Object.freeze({verified:true,assignmentId:ASSIGNMENT,digest:candidate.digest,
  sourceCommit:BASE,candidateSha:candidate.sha,browserRunId:browser.runId,
  stagingCommit,stagingVersion:staging.version,stagingRunId:staging.runId,
  authenticatedEvidenceDigest:live.evidenceDigest});
 const saved=await ports.finishExpected({batchId:BATCH,position:1,assignmentId:ASSIGNMENT,
  manifestDigest:claim.manifestDigest,expectedRevision:claim.revision,lease:claim.lease,receipt});
 if(saved?.status!=='verified'||saved.assignmentId!==ASSIGNMENT||saved.digest!==receipt.digest||
    saved.revision!==claim.revision+1||saved.leased!==false)
  throw Error('Durable overnight completion readback does not match');
 return saved;
}
