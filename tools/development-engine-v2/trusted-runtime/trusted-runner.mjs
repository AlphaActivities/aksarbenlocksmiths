import { checkMikeGitHubIdentity } from './mike-github-identity.mjs';
import { checkNavigationQueue, verifyQueueConnection } from './queue-check.mjs';
import { standaloneInference } from '../standalone-inference.mjs';
import { models } from '../workers-ai.mjs';
export { readProtectedOvernightStatus } from './overnight-private-status-bridge.mjs';
export { makePrivateOvernight0800Preflight } from './overnight-0800-pilot-preflight.mjs';
// Export is inert until a separately reviewed private Workflow supplies a verified grant and browser.
export { verifyOvernight0800ThroughPrivateBinding } from './overnight-0800-service-verifier.mjs';
// An inert, separate signature readback for the independently approved v4 grant.
export { readPublishedOvernight0800V4, verifyOvernight0800V4 } from './overnight-0800-v4-verifier.mjs';
export { makeOvernight0800V4Execution } from './overnight-0800-v4-execution.mjs';

export default {
  fetch() {
    return new Response(null, { status: 404 });
  },
  async scheduled(_controller, env) {
    if (env.MIKE_GITHUB_PREFLIGHT_ENABLED === '1') {
      const result = await checkMikeGitHubIdentity(env);
      console.log('Mike GitHub identity preflight passed:', result.branchRulesetId, result.tagRulesetId);
      return;
    }
    if (env.QUEUE_SMOKE_ENABLED === '1') await verifyQueueConnection(env.ALPHA_V2_QUEUE);
    if (env.NAVIGATION_QA_CHECK_ENABLED === '1') {
      const result = await checkNavigationQueue(env.ALPHA_V2_QUEUE, {
        client: env.NAVIGATION_QA_CLIENT,
        sha: env.NAVIGATION_QA_COMMIT
      });
      console.log('Navigation QA evidence:', result.status, result.runId ?? '');
    }
    if (env.INFERENCE_SMOKE_ENABLED !== '1') return;
    const inference = standaloneInference({
      account: env.ALPHA_CLOUDFLARE_ACCOUNT,
      token: env.CLOUDFLARE_API_TOKEN,
      freePlanConfirmed: env.WORKERS_FREE_CONFIRMED === '1'
    });
    for (const model of Object.values(models)) {
      await inference.run(model, {
        messages: [{ role: 'user', content: 'Respond with the word ready.' }],
        max_tokens: 32
      });
    }
    console.log('Both allowlisted Workers AI smoke requests passed.');
  }
};
