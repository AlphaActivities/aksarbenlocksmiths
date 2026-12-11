import {basename} from 'node:path';
import {validateAssignmentEvidenceManifest, verifyAssignmentEvidenceCaptures} from './overnight-8019-evidence-capture.mjs';

import {assignmentEvidencePrefix} from './assignment-evidence-storage-keys.mjs';
const createOnly = {etagDoesNotMatch: '*'};

// The bucket must be bound privately. A receipt is the publication marker:
// a partial image upload is never visible as a completed evidence bundle.
export function makeAssignmentPrivateRetention(bucket, assignmentId) {
  const prefix = assignmentEvidencePrefix(assignmentId);
  const receiptKey = prefix + '/receipt.json';
  if (typeof bucket?.put !== 'function' || typeof bucket?.get !== 'function') {
    throw Error('Private evidence bucket unavailable');
  }
  return async ({authorization, manifest, images}) => {
    const accepted = validateAssignmentEvidenceManifest(manifest, assignmentId);
    const receipt = await verifyAssignmentEvidenceCaptures(accepted, '/private-evidence', assignmentId, {
      read: async path => images.get(basename(path))
    });
    const captures = receipt.captures.map(capture => ({
      ...capture, objectKey: prefix + '/images/' + capture.sha256 + '.png'
    }));
    const record = JSON.stringify({
      ...receipt, captures,
      before: authorization.before,
      after: authorization.after,
      candidateSha: accepted.candidateSha,
      stagingRunId: accepted.stagingRunId,
      browserRunId: accepted.browserRunId,
      visualEvidenceDigest: accepted.visualEvidenceDigest
    });
    const readReceipt = async () => {
      const existing = await bucket.get(receiptKey);
      if (!existing) return false;
      if (await existing.text() !== record) throw Error('Conflicting private evidence receipt');
      return true;
    };

    if (!(await readReceipt())) {
      for (const capture of captures) {
        const stored = await bucket.put(capture.objectKey, images.get(capture.filename), {
          onlyIf: createOnly, httpMetadata: {contentType: 'image/png'}
        });
        if (!stored) {
          const existing = await bucket.get(capture.objectKey);
          if (!existing || !Buffer.from(await existing.arrayBuffer()).equals(images.get(capture.filename))) {
            throw Error('Conflicting private evidence image');
          }
        }
      }
      await bucket.put(receiptKey, record, {
        onlyIf: createOnly, httpMetadata: {contentType: 'application/json'}
      });
      if (!(await readReceipt())) throw Error('Private evidence receipt is missing');
    }
    return {visualEvidenceDigest: accepted.visualEvidenceDigest, private: true, receiptKey};
  };
}

export function make8019PrivateRetention(bucket) {
  return makeAssignmentPrivateRetention(bucket, '8019');
}
