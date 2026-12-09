import {makeOvernight0800BrowserLauncher} from './overnight-0800-browser-launcher.mjs';
import {collectOvernight0800ServiceVisual} from '../overnight-0800-service-visual.mjs';
import {makeOvernight0800DeploymentReader} from './overnight-0800-deployment-reader.mjs';
import {readOvernightV4BrowserReceipt} from './overnight-0800-browser-receipt.mjs';
import {validateOvernight0800ServiceEvidence} from './overnight-0800-service-evidence.mjs';
import {readStagingReceipt} from './dynamic-staging.mjs';
import {withMikeGitHubInstallation} from './mike-github-identity.mjs';
import {readPublishedOvernight0800V4} from './overnight-0800-v4-verifier.mjs';

const sha=/^[a-f0-9]{40}$/;
const digest=/^[a-f0-9]{64}$/;

// Connect only from a reviewed private workflow that verifies the active grant.
// Its operating account must confirm free usage before enabling the launch gate.
export async function verifyOvernight0800ThroughPrivateBinding({env,scope,registration,launchBrowser=makeOvernight0800BrowserLauncher(env)}) {
 if(env?.WORKERS_FREE_CONFIRMED!=='1'||env.ALPHA_V2_OVERNIGHT_SERVICE_VISUAL_ENABLED!=='1')
  throw Error('Private overnight browser is disabled');
 if(scope?.batchId!=='0800'||scope.assignmentId!=='8018'||!sha.test(scope.stagingCommit??'')||
    !sha.test(scope.candidateBase??'')||!sha.test(scope.candidateSha??'')||
    !digest.test(scope.candidateDigest??'')||registration?.batchId!=='0800'||
    registration?.manifestDigest!=='78851cb53b64ae7093ffbac11a244028621caea358011f0b9e5f22992485e5b9'||
    registration?.sourceCommit!==scope.candidateBase||
    scope.candidateBase!=='94ec26a7f0536afd42c9a94df73162225de783b5'||
    scope.stagingCommit===scope.candidateBase||
    typeof launchBrowser!=='function')
  throw Error('Private overnight browser scope rejected');
 const grant=await readPublishedOvernight0800V4({registered:registration});
 if(grant.verified!==true||grant.manifestDigest!==registration.manifestDigest||
    grant.sourceWorkerVersion!==registration.sourceWorkerVersion||
    Date.now()<grant.windowStart||Date.now()>=grant.windowEnd)
  throw Error('Current protected v4 grant unavailable');

 const accepted=await withMikeGitHubInstallation(env,request=>readOvernightV4BrowserReceipt({
  request,commit:scope.candidateSha,candidate:{base:scope.candidateBase,digest:scope.candidateDigest}
 }));
 if(accepted.state!=='passed')throw Error('Independent v4 candidate acceptance unavailable');
 const readDeployment=makeOvernight0800DeploymentReader({binding:env.ALPHA_VISUAL_ASSETS,
  readStagingReceipt:commit=>withMikeGitHubInstallation(env,request=>readStagingReceipt(request,commit))});
 const deployment=await readDeployment(scope.stagingCommit);
 if(deployment.receipt.version===grant.sourceWorkerVersion)
  throw Error('Staging has not changed from the signed baseline');
 const browser=await launchBrowser();
 try{
  const visual=await collectOvernight0800ServiceVisual({browser,stagingCommit:scope.stagingCommit,
   candidate:accepted.receipt,readDeployment:async commit=>{
    if(commit!==deployment.receipt.sha)throw Error('Private staging commit changed');
    await deployment.verifyVersion();
    return deployment;
   }});
  await validateOvernight0800ServiceEvidence({visual,candidate:accepted.receipt,
   staging:deployment.receipt,sourceCommit:grant.sourceCommit,sourceVersion:grant.sourceWorkerVersion});
  return visual;
 }finally{await browser.close()}
}
