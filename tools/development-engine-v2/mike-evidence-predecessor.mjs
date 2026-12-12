export function makeMikeVerifiedPredecessor({registerSql, predecessorStorage, readDeployment}) {
  if (typeof registerSql !== 'function' || typeof predecessorStorage?.get !== 'function' ||
      typeof readDeployment !== 'function') throw Error('Trusted predecessor providers required');
  return async ({assignmentId, signerCommit, expectedCommit}) => {
    if (assignmentId !== '8019' || !/^[a-f0-9]{40}$/.test(signerCommit ?? '') ||
        !/^[a-f0-9]{40}$/.test(expectedCommit ?? '')) throw Error('Invalid Mike predecessor request');
    const [row] = await registerSql`select engine_v2.command_center_read_mike_8019_predecessor(
      ${signerCommit}
    ) as predecessor`;
    const saved = row?.predecessor;
    const key = 'alpha-v2/private-evidence/8019/receipt.json';
    if (saved?.receiptKey !== key || !/^[a-f0-9]{64}$/.test(saved.visualEvidenceDigest ?? '')) return null;
    const object = await predecessorStorage.get(key);
    const receipt = object && await object.json();
    if (receipt?.assignmentId !== '8019' || receipt.verified !== true ||
        receipt.visualEvidenceDigest !== saved.visualEvidenceDigest ||
        receipt.after?.commit !== expectedCommit) return null;
    const deployed = await readDeployment({commit: expectedCommit, version: receipt.after.version});
    if (deployed?.receipt?.state !== 'verified' || deployed.receipt.sha !== expectedCommit ||
        deployed.receipt.version !== receipt.after.version) return null;
    return {verified: true, assignmentId, signerCommit, commit: expectedCommit, version: receipt.after.version};
  };
}
