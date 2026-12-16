// Review only: deployment requires reviewed capability grants and signed recovery authorization.
import {makeMikeEvidenceDatabasePorts} from './mike-evidence-hyperdrive.mjs';
export function makeMikeRecoveryDatabasePorts(env, postgres) {
  const {registerSql} = makeMikeEvidenceDatabasePorts(env, postgres);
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
  return {claim, confirm};
}
