import {collectOvernight0800ServiceVisual} from '../overnight-0800-service-visual.mjs';
import {makeOvernight0800DeploymentReader} from './overnight-0800-deployment-reader.mjs';
import {readOvernightBrowserReceipt} from './overnight-0800-browser-receipt.mjs';
import {readStagingReceipt} from './dynamic-staging.mjs';
import {withMikeGitHubInstallation} from './mike-github-identity.mjs';
import {readPublishedOvernight0800V4} from './overnight-0800-v4-verifier.mjs';

const sha=/^[a-f0-9]{40}$/;
const digest=/^[a-f0-9]{64}$/;

// Connect only from a reviewed private workflow that verifies the active grant.
// Its operating account must confirm free usage before enabling the launch gate.
export async function verifyOvernight0800ThroughPrivateBinding({env,scope,registration,launchBrowser}) {
 if(env?.WORKERS_FREE_CONFIRMED!=='1'||env.ALPHA_V2_OVERNIGHT_SERVICE_VISUAL_ENABLED!=='1')
  throw Error('Private overnight browser is disabled');
 if(scope?.batchId!=='0800'||scope.assignmentId!=='8018'||!sha.test(scope.stagingCommit??'')||
    !sha.test(scope.candidateBase??'')||!sha.test(scope.candidateSha??'')||
    !digest.test(scope.candidateDigest??'')||registration?.batchId!=='0800'||
    registration?.manifestDigest!=='78851cb53b64ae7093ffbac11a244028621caea358011f0b9e5f22992485e5b9'||
    registration?.sourceCommit!==scope.candidateBase||
    scope.candidateBase!=='94ec26a7f0536afd42c9a94df73162225de783b5'||
    scope.stagingCommit!==scope.candidateBase||
    typeof launchBrowser!=='function')
  throw Error('Private overnight browser scope rejected');
 const grant=await readPublishedOvernight0800V4({registered:registration});
 if(grant.verified!==true||grant.manifestDigest!==registration.manifestDigest||
    grant.sourceWorkerVersion!==registration.sourceWorkerVersion||
    Date.now()<grant.windowStart||Date.now()>=grant.windowEnd)
  throw Error('Current protected v4 grant unavailable');
 const readDeployment=makeOvernight0800DeploymentReader({binding:env.ALPHA_VISUAL_ASSETS,
  readStagingReceipt:commit=>withMikeGitHubInstallation(env,request=>readStagingReceipt(request,commit))});
 // The legacy v3 browser receipt is pinned to a different source and
 // manifest digest. Never reuse it as approval for the new v4 staging base.
 // A dedicated v4 acceptance reader must be independently wired first.
 if(env.ALPHA_V2_OVERNIGHT_V4_CANDIDATE_ACCEPTED!=='1')
  throw Error('Independent v4 candidate acceptance not integrated');
 throw Error('Protected v4 browser receipt reader not yet integrated');
 // Remaining v4 browser gate remains closed until separately reviewed.
 // Never launch on old v3 candidate or staging receipts.
}
