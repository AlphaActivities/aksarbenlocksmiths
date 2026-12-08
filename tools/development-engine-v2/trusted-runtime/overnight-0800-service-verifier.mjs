import {collectOvernight0800ServiceVisual} from '../overnight-0800-service-visual.mjs';
import {makeOvernight0800DeploymentReader} from './overnight-0800-deployment-reader.mjs';
import {readOvernightBrowserReceipt} from './overnight-0800-browser-receipt.mjs';
import {readStagingReceipt} from './dynamic-staging.mjs';
import {withMikeGitHubInstallation} from './mike-github-identity.mjs';

const sha=/^[a-f0-9]{40}$/;
const digest=/^[a-f0-9]{64}$/;

// Connect only from a reviewed private workflow that verifies the active grant.
// Its operating account must confirm free usage before enabling the launch gate.
export async function verifyOvernight0800ThroughPrivateBinding({env,scope,launchBrowser}) {
 if(env?.WORKERS_FREE_CONFIRMED!=='1'||env.ALPHA_V2_OVERNIGHT_SERVICE_VISUAL_ENABLED!=='1')
  throw Error('Private overnight browser is disabled');
 if(scope?.batchId!=='0800'||scope.assignmentId!=='8018'||!sha.test(scope.stagingCommit??'')||
    !sha.test(scope.candidateBase??'')||!sha.test(scope.candidateSha??'')||
    !digest.test(scope.candidateDigest??'')||typeof launchBrowser!=='function')
  throw Error('Private overnight browser scope rejected');
 const readDeployment=makeOvernight0800DeploymentReader({binding:env.ALPHA_VISUAL_ASSETS,
  readStagingReceipt:commit=>withMikeGitHubInstallation(env,request=>readStagingReceipt(request,commit))});
 const accepted=await withMikeGitHubInstallation(env,request=>readOvernightBrowserReceipt({
  request,commit:scope.candidateSha,candidate:{base:scope.candidateBase,digest:scope.candidateDigest}
 }));
 if(accepted.state!=='passed')throw Error('Independent overnight candidate acceptance unavailable');
 // Confirm the private staging identity before consuming any browser budget.
 const deployment=await readDeployment(scope.stagingCommit);
 const browser=await launchBrowser();
 try{
  return await collectOvernight0800ServiceVisual({browser,stagingCommit:scope.stagingCommit,
   candidate:accepted.receipt,readDeployment:async commit=>{
    if(commit!==deployment.receipt.sha)throw Error('Private staging commit changed');
    await deployment.verifyVersion();
    return deployment;
   }});
 }finally{await browser.close()}
}
