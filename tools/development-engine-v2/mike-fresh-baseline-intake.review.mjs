// Review-only validation. No execution, authorization, storage writes or historical attestation.
import { createHash } from 'node:crypto';
import { decodeMikePngPixels } from './mike-png-pixels.review.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const widths = [390, 820, 1440];
const baselineCommit = '5881856e33b53e849c36d0ba1b9c598ed49f4388';
const baselineVersion = '299e989c-7101-4cc1-821a-489c1d0f9954';

export async function inspectFreshMikeBaseline({ readCapture, readPreviewIdentity }) {
  const check = async () => {
    const identity = await readPreviewIdentity();
    if (identity?.commit !== baselineCommit || identity?.version !== baselineVersion ||
        identity?.scope !== 'mike-private-staging' || identity?.syntheticFixture !== true)
      throw new Error('Unexpected private baseline identity');
  };
  await check();
  const captures = [];
  for (const width of widths) {
    const capture = await readCapture(width);
    if (!(capture?.bytes instanceof Uint8Array) || capture.bytes.byteLength > 16000000 ||
        capture.bytes.byteLength < 24) throw new Error('Invalid capture bytes');
    const bytes = Buffer.from(capture.bytes);
    const pixels = await decodeMikePngPixels(bytes);
    if (pixels?.complete !== true || pixels.width !== width ||
        !Number.isSafeInteger(pixels.height) || pixels.height < 1 ||
        !/^[a-f0-9]{64}$/.test(pixels.pixelDigest))
      throw new Error('Invalid decoded capture');
    captures.push(Object.freeze({width, height:pixels.height, bytes:bytes.length,
      sha256:sha(bytes), pixelDigest:pixels.pixelDigest}));
  }
  await check();
  return Object.freeze({assignmentId:'8019', baselineCommit, baselineVersion,
    provenance:'fresh-baseline-review-only', historicalProvenanceVerified:false,
    executionAuthorized:false, independentReviewRequired:true,
    captures:Object.freeze(captures)});
}
