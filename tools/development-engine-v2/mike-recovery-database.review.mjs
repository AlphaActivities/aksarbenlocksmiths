// Review only: deployment requires reviewed capability grants and signed recovery authorization.
import {makeMikeEvidenceDatabasePorts} from './mike-evidence-hyperdrive.mjs';
export function makeMikeRecoveryDatabasePorts(env, postgres) {
  const {registerSql, finishSql} = makeMikeEvidenceDatabasePorts(env, postgres);
  async function claim({assignmentId, originalInstance, originalManifest, grantDigest}) {
    const [row] = await registerSql`select engine_v2.command_center_claim_mike_recovery(${assignmentId}::text,${originalInstance}::text,${originalManifest}::text,${grantDigest}::text) as result`;
    if (!row?.result) throw Error('Recovery claim not returned');
    return row.result;
  }
  async function confirm({assignmentId, instanceId, grantDigest}) {
    const [row] = await registerSql`select engine_v2.command_center_confirm_mike_recovery_launch(${assignmentId}::text,${instanceId}::text,${grantDigest}::text) as result`;
    if (!row?.result) throw Error('Recovery confirmation not returned');
    return row.result;
  }
  async function finish({assignmentId, instanceId, grantDigest, lease, digest, objectKey}) {
    if (assignmentId !== '8019' || instanceId !== 'alpha-v2-recovery-8019-' + grantDigest ||
        !/^[a-f0-9]{64}$/.test(grantDigest ?? '') ||
        !/^[a-f0-9]{64}$/.test(digest ?? '') ||
        !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(lease ?? '') ||
        objectKey !== 'alpha-v2/private-evidence/8019/receipt.json') throw Error('Invalid recovery completion identity');
    const [row] = await finishSql`select engine_v2.command_center_finish_mike_recovery(${assignmentId}::text,${instanceId}::text,${grantDigest}::text,${lease}::uuid,${digest}::text,${objectKey}::text) as result`;
    if (row?.result?.assignmentId !== assignmentId || row.result.status !== 'verified' ||
        row.result.visualEvidenceDigest !== digest) throw Error('Recovery completion not verified');
    return row.result;
  }
  async function consumeIntent({instanceId, grantDigest}) {
    const [row] = await registerSql`select engine_v2.command_center_consume_mike_launch_intent(${instanceId}::text,${grantDigest}::text) as result`;
    if (typeof row?.result?.acquired !== 'boolean' || row.result.instanceId !== instanceId || row.result.grantDigest !== grantDigest) throw Error('Invalid launch permit response');
    return row.result;
  }
  return {claim, confirm, finish, consumeIntent};
}
