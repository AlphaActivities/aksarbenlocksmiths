import {basename} from 'node:path';
import {validate8019Manifest, verify8019Captures} from './overnight-8019-evidence-capture.mjs';

const prefix = 'alpha-v2/private-evidence/8019';
const receiptKey = prefix + '/receipt.json';
const createOnly = {etagDoesNotMatch: '*'};

// The bucket must be bound privately. A receipt is the publication marker:
// a partial image upload is never visible as a completed evidence bundle.
export function make8019PrivateRetention(bucket) {
  if (typeof bucket?.put !== 'function' || typeof bucket?.get !== 'function') {
    throw Error('Private evidence bucket unavailable');
  }
  return async ({authorization, manifest, images}) => {
    const accepted = validate8019Manifest(manifest);
    const receipt = await verify8019Captures(accepted, '/private-evidence', {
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
        await bucket.put(capture.objectKey, images.get(capture.filename), {
          onlyIf: createOnly, httpMetadata: {contentType: 'image/png'}
        });
      }
      await bucket.put(receiptKey, record, {
        onlyIf: createOnly, httpMetadata: {contentType: 'application/json'}
      });
      if (!(await readReceipt())) throw Error('Private evidence receipt is missing');
    }
    return {visualEvidenceDigest: accepted.visualEvidenceDigest, private: true, receiptKey};
  };
}
