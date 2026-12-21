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
  // Completion replay is a read-only proof; it never manufactures a receipt.
  // Requires independent schema privileges and immutable receipt evidence.
  async function verifyCompletion({assignmentId, instanceId, grantDigest}) {
    if (assignmentId !== '8019' || !/^[a-f0-9]{64}$/.test(grantDigest ?? '') ||
        instanceId !== 'alpha-v2-recovery-8019-' + grantDigest) {
      throw Error('Invalid completion lookup identity');
    }
    const rows = await finishSql`select engine_v2.command_center_read_mike_recovery_completion(
      ${assignmentId}::text,${instanceId}::text,${grantDigest}::text) as result`;
    if (!Array.isArray(rows) || rows.length !== 1) throw Error('Ambiguous completion lookup');
    const receipt=rows[0]?.result;
    if (receipt?.status !== 'verified' || receipt.assignmentId !== assignmentId ||
        receipt.instanceId !== instanceId || receipt.grantDigest !== grantDigest ||
        !/^[a-f0-9]{64}$/.test(receipt.visualEvidenceDigest ?? '')) {
      throw Error('Completion reconciliation required');
    }
    return Object.freeze({status:'verified', assignmentId, instanceId,
      grantDigest, visualEvidenceDigest:receipt.visualEvidenceDigest});
  }
  async function readOriginal(assignmentId) {
    if (assignmentId !== '8019') throw Error('Invalid original registration identity');
    const rows=await registerSql`select engine_v2.command_center_read_mike_original(${assignmentId}::text) as result`;
    if(!Array.isArray(rows)||rows.length!==1) throw Error('Ambiguous original registration');
    const original=rows[0]?.result;
    if(original?.assignment_id!=='8019'||
       !/^[a-f0-9]{64}$/.test(original.manifest_digest??'')||
       original.instance_id!=='alpha-v2-8019-'+original.manifest_digest||
       original.signer_commit!=='e944d70f9fdf835989c062e1c8df6a97dc15fe15')
      throw Error('Original registration unavailable');
    return Object.freeze({...original});
  }
  return {claim, confirm, finish, consumeIntent, verifyCompletion, readOriginal};
}
