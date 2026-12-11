// Private, dedicated Hyperdrive connection. The caller must first check the
// verified registration lease and bind it to this workflow instance.
export function make8019PostgresCompletion({bucket, sql}) {
  if (typeof bucket?.get !== 'function' || typeof sql !== 'function') {
    throw Error('Private completion dependencies unavailable');
  }
  return async ({plan, after, receipt, visualEvidenceDigest}) => {
    if (plan?.assignmentId !== '8019' || receipt?.verified !== true ||
        !/^[a-f0-9]{64}$/.test(visualEvidenceDigest ?? '') ||
        !/^[a-f0-9]{64}$/.test(plan.manifestDigest ?? '') ||
        !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(plan.lease ?? '')) {
      throw Error('Verified 8019 receipt required');
    }
    const key = 'alpha-v2/private-evidence/8019/receipt.json';
    const object = await bucket.get(key);
    const saved = object ? await object.json() : null;
    if (saved?.assignmentId !== '8019' || saved.verified !== true ||
        saved.visualEvidenceDigest !== visualEvidenceDigest ||
        saved.candidateSha !== plan.candidateSha ||
        saved.before?.commit !== plan.before.commit || saved.before?.version !== plan.before.version ||
        saved.after?.commit !== after.commit || saved.after?.version !== after.version ||
        saved.browserRunId !== plan.browserRunId || saved.stagingRunId !== after.stagingRunId ||
        saved.captures?.length !== 6) {
      throw Error('Stored 8019 receipt differs from verified workflow evidence');
    }
    const rows = await sql`select engine_v2.command_center_finish_8019(
      ${visualEvidenceDigest}, ${key}, ${plan.manifestDigest}, ${plan.lease}::uuid
    ) as completion`;
    return rows[0]?.completion;
  };
}
