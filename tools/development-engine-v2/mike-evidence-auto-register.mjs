import {assignmentEvidencePrefix} from './assignment-evidence-storage-keys.mjs';

const digest = /^[a-f0-9]{64}$/;
const sha = /^[a-f0-9]{40}$/;
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

// Available only from the authenticated private Workflow control plane.
// Verify the grant, active private baseline and predecessor before any DB write.
export function makeMikeAuthorizedRegistrar({loadSignedIntent, registerSql, readDeployment}) {
  if ([loadSignedIntent, registerSql, readDeployment].some(p => typeof p !== 'function')) {
    throw TypeError('Private Mike registrar dependencies required');
  }
  return async ({assignmentId, manifestDigest, instanceId}) => {
    assignmentEvidencePrefix(assignmentId);
    if (!digest.test(manifestDigest ?? '') || instanceId !== `alpha-v2-${assignmentId}-${manifestDigest}`) {
      throw Error('Signed Mike registration identity differs');
    }
    const plan = await loadSignedIntent({assignmentId, manifestDigest});
    if (plan?.assignmentId !== assignmentId || plan.manifestDigest !== manifestDigest ||
        plan.client !== 'mike' || plan.productionAllowed !== false ||
        plan.customerDataAccess !== false || plan.additionalSpendCents !== 0 ||
        !sha.test(plan.signerCommit ?? '') || !sha.test(plan.before?.commit ?? '') ||
        !uuid.test(plan.before?.version ?? '')) throw Error('Signed Mike registration denied');
    const deployment = await readDeployment(plan.before);
    const current = deployment?.receipt;
    if (current?.state !== 'verified' || current.sha !== plan.before.commit || current.version !== plan.before.version) {
      throw Error('Verified private staging baseline differs before registration');
    }
    const rows = await registerSql`select engine_v2.command_center_register_mike_evidence(
      ${assignmentId}, ${manifestDigest}, ${plan.signerCommit}
    ) as registration`;
    const saved = rows[0]?.registration;
    if (saved?.assignmentId !== assignmentId || saved.manifestDigest !== manifestDigest ||
        saved.instanceId !== instanceId || !uuid.test(saved.lease ?? '')) {
      throw Error('Private Mike registration was not confirmed');
    }
    return saved.lease;
  };
}
