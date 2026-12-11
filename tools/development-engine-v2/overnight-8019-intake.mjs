import {assignmentEvidencePrefix} from './assignment-evidence-storage-keys.mjs';

// Private intake. Authorization must verify the owner, standing grant,
// revocation state and the canonical manifest digest before registration.
export async function submitMikeEvidence({request, authorize, sql, workflows}, assignmentId) {
  assignmentEvidencePrefix(assignmentId);
  if (typeof authorize !== 'function' || typeof sql !== 'function' ||
      typeof workflows?.createOrGet !== 'function') throw Error('Private intake dependencies unavailable');
  const scope = await authorize(request);
  if (scope?.assignmentId !== assignmentId || scope.client !== 'mike' ||
      scope.productionAllowed !== false || scope.customerDataAccess !== false ||
      scope.additionalSpendCents !== 0 || !/^[a-f0-9]{64}$/.test(scope.manifestDigest ?? '') ||
      !/^[a-f0-9]{40}$/.test(scope.signerCommit ?? '')) {
    throw Error('8019 standing authorization denied');
  }

  const rows = await sql`select engine_v2.command_center_register_mike_evidence(
    ${assignmentId},
    ${scope.manifestDigest}, ${scope.signerCommit}
  ) as registration`;
  const saved = rows[0]?.registration;
  const id = `alpha-v2-${assignmentId}-${scope.manifestDigest}`;
  if (saved?.assignmentId !== assignmentId || saved.manifestDigest !== scope.manifestDigest ||
      saved.instanceId !== id ||
      !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(saved.lease ?? '')) {
    throw Error('8019 registration was not confirmed');
  }
  const workflow = await workflows.createOrGet({id, params: {
    assignmentId: saved.assignmentId, manifestDigest: saved.manifestDigest, lease: saved.lease
  }});
  if (workflow?.id !== id) throw Error('8019 workflow dispatch was not confirmed');
  return {assignmentId: saved.assignmentId, instanceId: id, status: 'submitted'};
}

export function submit8019(ports) {
  return submitMikeEvidence(ports, '8019');
}
