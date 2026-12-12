import {assignmentEvidencePrefix} from './assignment-evidence-storage-keys.mjs';
import {openAssignmentStorageSession} from './overnight-8019-storage-session.mjs';
import {makeAssignmentPrivateEvidenceRunner} from './overnight-8019-private-runner.mjs';
import {makeMikeEvidencePostgresCompletion} from './overnight-8019-completion-postgres.mjs';
import {runMikeEvidenceWorkflow} from './overnight-8019-workflow.mjs';

export async function runRegisteredMikeEvidence({event, step, env, ports}) {
  if (env?.ALPHA_V2_MIKE_EVIDENCE_ENABLED !== '1') throw Error('Mike evidence execution disabled');
  const {assignmentId, manifestDigest} = event?.payload ?? {};
  let lease = event?.payload?.lease;
  assignmentEvidencePrefix(assignmentId);
  if (!/^[a-f0-9]{64}$/.test(manifestDigest ?? '') ||
      event.instanceId !== `alpha-v2-${assignmentId}-${manifestDigest}`) {
    throw Error('Private Mike workflow identity differs from registration');
  }
  if (lease === undefined) {
    if (Object.keys(event.payload).sort().join(',') !== 'assignmentId,manifestDigest' ||
        typeof ports.registerAuthorizedIntent !== 'function' || typeof step?.do !== 'function') {
      throw Error('Authorized private registration is unavailable');
    }
    lease = await step.do(assignmentId + ' verify and register signed intent',
      {retries:{limit:0,delay:'1 second'},timeout:'30 seconds'}, () => ports.registerAuthorizedIntent({assignmentId, manifestDigest, instanceId:event.instanceId}));
  }
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(lease ?? '')) {
    throw Error('Private Mike workflow identity differs from registration (lease)');
  }
  const plan = await ports.loadAuthorizedPlan({assignmentId, manifestDigest, lease});
  if (plan?.assignmentId !== assignmentId || plan.manifestDigest !== manifestDigest ||
      plan.lease !== lease || plan.client !== 'mike' || plan.productionAllowed !== false ||
      plan.customerDataAccess !== false || plan.additionalSpendCents !== 0) {
    throw Error('Registered Mike plan does not match workflow');
  }
  const bucket = await openAssignmentStorageSession({
    createClient: ports.createClient,
    publishableKey: env.MIKE_EVIDENCE_SUPABASE_KEY,
    email: env.MIKE_EVIDENCE_SUPABASE_EMAIL,
    password: env.MIKE_EVIDENCE_SUPABASE_PASSWORD,
    userId: env.MIKE_EVIDENCE_SUPABASE_USER_ID
  }, assignmentId);
  const complete = makeMikeEvidencePostgresCompletion({bucket, sql: ports.finishSql}, assignmentId);
  const evidence = makeAssignmentPrivateEvidenceRunner({
    bucket,
    authorize: scope => ports.authorizeEvidence(plan, scope),
    browser: ports.browser,
    readDeployment: ports.readDeployment
  }, assignmentId);
  return runMikeEvidenceWorkflow({
    step, loadAuthorizedPlan: async () => plan, evidence, promote: ports.promote,
    confirmDeployment: ports.confirmDeployment, complete
  }, assignmentId);
}
