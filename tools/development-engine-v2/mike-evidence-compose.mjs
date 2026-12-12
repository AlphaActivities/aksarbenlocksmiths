import {makeMikeEvidenceDatabasePorts} from './mike-evidence-hyperdrive.mjs';
import {makeMikeGitHubPromotion, makeMikeDeploymentEvidence} from './mike-evidence-github-promotion.mjs';
import {makeMikeDeploymentBridge} from './mike-evidence-deployment-bridge.mjs';
import {makeMikeVerifiedPredecessor} from './mike-evidence-predecessor.mjs';
import {makeMikeSignedIntentLoader, makeMikeSignedPlanLoader} from './mike-evidence-signer-provider.mjs';
import {makeMikeStagingConfirmation, makeMikeStagingPromotion} from './mike-evidence-staging-promotion.mjs';

import {makeMikeCaptureAuthorization} from './mike-evidence-capture-authorization.mjs';
import {makeMikeAuthorizedRegistrar} from './mike-evidence-auto-register.mjs';

export function composeMikeEvidencePorts(env, providers) {
  if (env?.ALPHA_V2_MIKE_EVIDENCE_ENABLED !== '1') throw Error('Mike evidence execution disabled');
  const {postgres, request, verifyPrivateStagingGuards, readActiveWorker,
    checkPrivateAccess, openVersionAssets, predecessorStorage, createClient,
    browser, acceptedEngineeringSha, signerCommit, fetcher} = providers ?? {};
  if (typeof createClient !== 'function' ||
      typeof browser?.newContext !== 'function') throw Error('Private evidence providers unavailable');
  const {registerSql, finishSql} = makeMikeEvidenceDatabasePorts(env, postgres);
  const promotion = makeMikeGitHubPromotion({request, verifyPrivateStagingGuards});
  const deployment = makeMikeDeploymentEvidence({request, acceptedEngineeringSha, readActiveWorker, checkPrivateAccess});
  const readDeployment = makeMikeDeploymentBridge({
    readVerifiedDeployment: ({commit}) => deployment.readDeployment({
      repository: 'AlphaActivities/aksarbenlocksmiths', branch: 'preview/cloudflare', commit
    }),
    openVersionAssets
  });
  const readVerifiedPredecessor = makeMikeVerifiedPredecessor({registerSql, predecessorStorage, readDeployment});
  const loadAuthorizedPlan = makeMikeSignedPlanLoader({signerCommit, registerSql, readVerifiedPredecessor, fetcher});
  const authorizeEvidence = makeMikeCaptureAuthorization({loadAuthorizedPlan, readDeployment});
  const loadSignedIntent = makeMikeSignedIntentLoader({signerCommit, readVerifiedPredecessor, fetcher});
  const registerAuthorizedIntent = makeMikeAuthorizedRegistrar({loadSignedIntent, registerSql, readDeployment});
  return {registerAuthorizedIntent, loadAuthorizedPlan, createClient, finishSql, authorizeEvidence, browser, readDeployment,
    promote: makeMikeStagingPromotion({...promotion, ...deployment, deferDeployment:true}),
    confirmDeployment: makeMikeStagingConfirmation({readDeployment:deployment.readDeployment})};
}
