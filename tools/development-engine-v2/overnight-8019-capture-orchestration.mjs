import {createHash} from 'node:crypto';
import {assignmentEvidencePrefix} from './assignment-evidence-storage-keys.mjs';
import {ASSIGNMENT_ID,EVIDENCE_KIND,VIEWPORTS,validateAssignmentEvidenceManifest,verifyAssignmentEvidenceCaptures} from './overnight-8019-evidence-capture.mjs';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const commitPattern = /^[a-f0-9]{40}$/;
const versionPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

// Ports are provided by the private runtime. The authorization port must verify
// the independent signature and revocation ledger against this exact request.
// The storage port must atomically retain the images and receipt or replay the
// identical receipt on a retry, rejecting a conflicting capture manifest.
export async function captureAssignmentPrivateEvidence(request, ports, assignmentId) {
  assignmentEvidencePrefix(assignmentId);
  for (const method of ['authorize', 'capture', 'retain']) {
    if (typeof ports?.[method] !== 'function') throw Error('Private evidence ports unavailable');
  }
  const {before, after, candidateSha, browserRunId, stagingRunId} = request;
  for (const revision of [before, after]) {
    if (!commitPattern.test(revision?.commit ?? '') || !versionPattern.test(revision?.version ?? '')) {
      throw Error('An immutable staging revision is required for each phase');
    }
  }
  if (before.version === after.version || before.commit === after.commit) {
    throw Error('Before and after must identify distinct staging revisions');
  }
  const authorization = Object.freeze({
    assignmentId, client: 'mike', target: 'private_staging_only',
    productionAllowed: false, customerDataAccess: false, additionalSpendCents: 0,
    before: Object.freeze({commit: before.commit, version: before.version}),
    after: Object.freeze({commit: after.commit, version: after.version}),
    candidateSha, browserRunId, stagingRunId
  });
  if (!commitPattern.test(candidateSha ?? '') ||
      [browserRunId, stagingRunId].some(id => !Number.isSafeInteger(id) || id < 1)) {
    throw Error('Independent candidate and deployment evidence is required');
  }
  if (await ports.authorize(authorization) !== true) throw Error('8019 authorization denied');

  const images = new Map();
  const captures = [];
  for (const phase of ['before', 'after']) {
    const revision = authorization[phase];
    for (const viewport of VIEWPORTS) {
      const result = await ports.capture({phase, viewport, commit: revision.commit, version: revision.version});
      if (result?.commit !== revision.commit || result?.version !== revision.version ||
          result?.privateAccessVerified !== true || !(result.bytes instanceof Uint8Array) ||
          result.bytes.length < 100 || result.bytes.length > 15_000_000) {
        throw Error('Browser capture did not prove the expected private staging revision');
      }
      const bytes = Buffer.from(result.bytes);
      const filename = `${assignmentId}-${phase}-${viewport}.png`;
      images.set(filename, bytes);
      captures.push({phase, viewport, filename, sha256: digest(bytes), bytes: bytes.length, mime: 'image/png', private: true});
    }
  }

  const visualEvidenceDigest = digest(JSON.stringify({authorization, captures}));
  const manifest = validateAssignmentEvidenceManifest({
    assignmentId, kind: EVIDENCE_KIND, source: 'private_staging_access_verified',
    candidateSha, stagingCommit: after.commit, stagingVersion: after.version,
    browserRunId, stagingRunId, visualEvidenceDigest, captures
  }, assignmentId);
  const receipt = await verifyAssignmentEvidenceCaptures(manifest, '/private-evidence', assignmentId, {
    read: async path => images.get(path.split('/').at(-1))
  });
  const stored = await ports.retain({authorization, manifest, receipt, images});
  if (stored?.visualEvidenceDigest !== visualEvidenceDigest || stored?.private !== true) {
    throw Error('Private evidence retention was not confirmed');
  }
  return {receipt, visualEvidenceDigest};
}

export function capture8019PrivateEvidence(request, ports) {
  return captureAssignmentPrivateEvidence(request, ports, ASSIGNMENT_ID);
}
