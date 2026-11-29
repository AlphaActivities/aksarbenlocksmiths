import { readMikeStagingDeployment } from './pilot-stage-evidence.mjs';
import { Buffer } from 'node:buffer';
import { allowedPaths } from '../batch-001-executor.mjs';
import { publishPilotCandidate } from './pilot-publisher.mjs';
import { pilotCandidateDigest } from './pilot-ci-adapter.mjs';

const repo = '/repos/AlphaActivities/aksarbenlocksmiths';
const sha = /^[a-f0-9]{40}$/;
const uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

export function pilotStaging(request, { loadVerifiedBatch, readWorkerDeployment = readMikeStagingDeployment }) {
  return {
    async promote({ client, sha: sourceSha }) {
      if (client !== 'mike' || !sha.test(sourceSha ?? '')) throw Error('Staging scope rejected');
      const receipt = await loadVerifiedBatch(sourceSha);
      if (receipt?.sha !== sourceSha || !sha.test(receipt.stagingBase ?? '') ||
          receipt.notificationsPassed !== true || JSON.stringify(receipt.widths) !== '[390,820,1440]' ||
          JSON.stringify(receipt.verifiedPositions) !== '[1,2,3,4,5,6,7,8,9]' ||
          receipt.digest !== await pilotCandidateDigest(receipt.files ?? {})) throw Error('Staging receipt rejected');
      const source = await request(repo + '/git/ref/heads/dev/v2-crm-navigation');
      if (source.object?.sha !== sourceSha || source.ref !== 'refs/heads/dev/v2-crm-navigation') {
        throw Error('Accepted staging source changed');
      }
      const files = Object.entries(receipt.files ?? {});
      if (!files.length || files.some(([path]) => !allowedPaths.includes(path))) throw Error('Staging paths rejected');
      for (const [path, data] of files) {
        const file = await request(repo + '/contents/' + path + '?ref=' + sourceSha);
        if (file.type !== 'file' || file.encoding !== 'base64' ||
            Buffer.from(file.content ?? '', 'base64').toString('utf8') !== data) {
          throw Error('Staging source bytes differ from the exact accepted commit');
        }
      }
      const result = await publishPilotCandidate(request, {
        mode: 'staging', base: receipt.stagingBase, candidate: receipt.files,
        acceptance: { passed:true, base:receipt.stagingBase, digest:receipt.digest,
          position:10, sourceSha, verifiedPositions:receipt.verifiedPositions }
      });
      // Called once. The durable workflow must persist this SHA before polling deployment.
      return { sha: sourceSha, stagingSha: result.sha };
    },

    async verify({ sha: sourceSha, stagingSha }) {
      if (!sha.test(sourceSha ?? '') || !sha.test(stagingSha ?? '')) throw Error('Invalid staging promotion receipt');
      const outcome = await readWorkerDeployment(stagingSha);
      if (outcome?.status === 'pending') return { status: 'pending' };
      if (outcome?.status !== 'success' || outcome.stagingSha !== stagingSha ||
          outcome.worker !== 'aksarben-admin-review' || !uuid.test(outcome.version ?? '') ||
          !Number.isSafeInteger(outcome.runId) || outcome.runId < 1 || outcome.accessRequired !== true) {
        throw Error('Exact private staging deployment evidence missing');
      }
      return { sha: sourceSha, stagingSha, runId: outcome.runId, version: outcome.version, verified: true };
    }
  };
}
