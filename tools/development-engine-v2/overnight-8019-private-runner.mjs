import {assignmentEvidencePrefix} from './assignment-evidence-storage-keys.mjs';
import {createHash} from 'node:crypto';
import {VIEWPORTS} from './overnight-8019-evidence-capture.mjs';
import {captureAssignmentPrivateEvidence} from './overnight-8019-capture-orchestration.mjs';
import {make8019PrivateBrowserCapture} from './overnight-8019-private-browser.mjs';
import {makeAssignmentPrivateRetention} from './overnight-8019-private-retention.mjs';

// Bind this entry point in the private workflow, with the independent grant
// verifier and version-pinned staging asset reader supplied by that workflow.
export function makeAssignmentPrivateEvidenceRunner({authorize, browser, readDeployment, bucket}, assignmentId) {
  const prefix = assignmentEvidencePrefix(assignmentId);
  if (typeof authorize !== 'function' || typeof readDeployment !== 'function' ||
      typeof browser?.newContext !== 'function') {
    throw Error('Private evidence runner dependencies unavailable');
  }
  const capture = make8019PrivateBrowserCapture({browser, readDeployment});
  const retain = makeAssignmentPrivateRetention(bucket, assignmentId);
  const checkpointKey = (commit, version, viewport) =>
    `${prefix}/before/${commit}/${version}/${viewport}.png`;
  const readBefore = async ({commit, version, viewport}) => {
    const object = await bucket.get(checkpointKey(commit, version, viewport));
    if (!object) return null;
    const bytes = new Uint8Array(await object.arrayBuffer());
    const sha = createHash('sha256').update(bytes).digest('hex');
    if (sha !== object.customMetadata?.sha256) throw Error('Stored before screenshot failed integrity check');
    return {commit, version, privateAccessVerified: true, bytes};
  };
  const run = request => captureAssignmentPrivateEvidence(request, {
    authorize,
    capture: async input => {
      if (input.phase === 'after') return capture(input);
      const saved = await readBefore(input);
      if (!saved) throw Error('Before screenshot checkpoint missing');
      return saved;
    },
    retain
  }, assignmentId);
  run.captureBefore = async ({commit, version}) => {
    if (!/^[a-f0-9]{40}$/.test(commit ?? '') ||
        !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(version ?? '')) {
      throw Error('Immutable before revision required');
    }
    const scope = {assignmentId, client: 'mike', target: 'private_staging_only',
      phase: 'before', before: {commit, version}, productionAllowed: false,
      customerDataAccess: false, additionalSpendCents: 0};
    if (await authorize(scope) !== true) throw Error('8019 before capture authorization denied');
    for (const viewport of VIEWPORTS) {
      const input = {commit, version, viewport};
      if (await readBefore(input)) continue;
      const {bytes} = await capture(input);
      if (!(bytes instanceof Uint8Array) || bytes.length < 100 || bytes.length > 15_000_000 ||
          ![137,80,78,71,13,10,26,10].every((byte, index) => bytes[index] === byte) ||
          new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(16) !== viewport) {
        throw Error('Invalid before screenshot');
      }
      const sha256 = createHash('sha256').update(bytes).digest('hex');
      await bucket.put(checkpointKey(commit, version, viewport), bytes, {
        onlyIf: {etagDoesNotMatch: '*'}, customMetadata: {sha256},
        httpMetadata: {contentType: 'image/png'}
      });
      if (!(await readBefore(input))) throw Error('Before screenshot checkpoint was not saved');
    }
  };
  return run;
}

export function make8019PrivateEvidenceRunner(options) {
  return makeAssignmentPrivateEvidenceRunner(options, '8019');
}
