// Review-only shared transaction primitive. No provider calls inside transaction.
export async function withOriginalExecutionLock(client, identity, operation) {
  if (!identity || identity.assignmentId !== '8019' ||
      !identity.instanceId || !identity.manifestDigest) throw new Error('invalid original identity');
  await client.query('BEGIN ISOLATION LEVEL READ COMMITTED');
  try {
    const locked = await client.query(
      'SELECT assignment_id FROM engine_v2.command_center_8019_execution WHERE assignment_id = $1 AND instance_id = $2 AND manifest_digest = $3 FOR UPDATE',
      [identity.assignmentId, identity.instanceId, identity.manifestDigest]);
    if (locked.rowCount !== 1) throw new Error('original execution not found');
    // Separate statements after acquiring lock see the previous holder's commit.
    const completion = await client.query(
      'SELECT assignment_id FROM engine_v2.command_center_8019_completion WHERE assignment_id = $1', [identity.assignmentId]);
    const claim = await client.query(
      'SELECT replacement_instance_id, state FROM engine_v2.mike_evidence_recovery_claims WHERE assignment_id = $1', [identity.assignmentId]);
    if (completion.rowCount || claim.rowCount) throw new Error('reconciliation required');
    const result = await operation(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch {}
    throw error;
  }
}
// Both original finisher and recovery registrar must use this primitive.
// Replacement finisher requires a separate claim-aware transition.
// Caller must reconcile uncertain commits and independently verify authorization.
