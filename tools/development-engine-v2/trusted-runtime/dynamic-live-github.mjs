import { Buffer } from 'node:buffer';
import { verifyMikeProductionGuards, withMikeGitHubInstallation } from './mike-github-identity.mjs';
import { dynamicAcceptanceTransport } from './dynamic-acceptance-transport.mjs';
import { validateDynamicEnvelope } from './dynamic-ci-adapter.mjs';
import { pilotCandidateDigest } from './pilot-ci-adapter.mjs';
import { dynamicQuarantinePath, publishPilotCandidate } from './pilot-publisher.mjs';

const repo = '/repos/AlphaActivities/aksarbenlocksmiths';
const legacyBranch = 'dev/development-engine-v2-results';
const luxuryBranch = 'review/batch002-acceptance';
const legacyWorkflow = '.github/workflows/alpha-v2-dynamic-browser.yml';
const luxuryWorkflow = '.github/workflows/alpha-v2-batch002-browser.yml';
const sha = /^[a-f0-9]{40}$/;
const legacyContext = 'alpha-v2/dynamic-browser';
const luxuryContext = 'alpha-v2/batch002-browser';

async function textAt(request, path, commit) {
  if (!sha.test(commit ?? '')) throw Error('Invalid GitHub commit');
  const file = await request(repo + '/contents/' + path + '?ref=' + commit);
  if (file.type !== 'file' || file.encoding !== 'base64' || !sha.test(file.sha ?? '')) {
    throw Error('Invalid GitHub content response');
  }
  return Buffer.from(file.content, 'base64').toString('utf8');
}

export function dynamicGitHubTransport(request, approved) {
  const isLuxury=approved?.batchId==='002';
  const branch=isLuxury?luxuryBranch:legacyBranch;
  const workflowPath=isLuxury?luxuryWorkflow:legacyWorkflow;
  const context=isLuxury?luxuryContext:legacyContext;
  return dynamicAcceptanceTransport({ approved, branch, workflowPath, transport: {
    async publishRequest(envelope) {
      const head = await request(repo + '/git/ref/heads/' + branch);
      if (head.ref !== 'refs/heads/' + branch || !sha.test(head.object?.sha ?? '')) {
        throw Error('Unexpected dynamic quarantine ref');
      }
      const base = head.object.sha;
      // Fail before writing if the real candidate workflow is absent.
      await textAt(request, workflowPath, base);
      const file = await request(repo + '/contents/' + dynamicQuarantinePath + '?ref=' + base)
        .catch(error => {
          if (error.message !== 'GitHub identity preflight HTTP 404') throw error;
          return null;
        });
      if (file) {
        if (file.type !== 'file' || file.encoding !== 'base64' || !sha.test(file.sha ?? '')) {
          throw Error('Invalid quarantine content response');
        }
        const previous = JSON.parse(Buffer.from(file.content, 'base64').toString('utf8'));
        if (previous.batchId === envelope.batchId && previous.position === envelope.position &&
            previous.base === envelope.base && previous.digest === envelope.digest) {
          await validateDynamicEnvelope(previous, approved);
          return { sha: base };
        }
      }
      const candidate = { [dynamicQuarantinePath]: JSON.stringify(envelope) + '\n' };
      return publishPilotCandidate(request, {
        mode: isLuxury?'luxuryQuarantine':'dynamicQuarantine', base, candidate,
        acceptance: { base, digest: await pilotCandidateDigest(candidate), passed: true }
      });
    },
    async readRequest(commit) {
      return JSON.parse(await textAt(request, dynamicQuarantinePath, commit));
    },
    async readEvidence(commit) {
      const statuses = await request(repo + '/commits/' + commit + '/statuses?per_page=50');
      if (!Array.isArray(statuses)) throw Error('Invalid GitHub status list');
      const status = statuses.find(s => s.context === context && s.creator?.login === 'github-actions[bot]');
      if (!status || status.state === 'pending') return { state: 'pending' };
      if (status.state !== 'success') return { state: 'failed' };
      const runId = /^https:\/\/github\.com\/AlphaActivities\/aksarbenlocksmiths\/actions\/runs\/([1-9][0-9]*)$/
        .exec(status.target_url ?? '')?.[1];
      if (!Number.isSafeInteger(Number(runId))) throw Error('Unexpected acceptance run URL');
      const run = await request(repo + '/actions/runs/' + runId);
      if (run.status !== 'completed') return { state: 'pending' };
      return { state: 'complete', status, run };
    }
  } });
}

export function scopedDynamicGitHub(env, approved, reviewed) {
  return {
    submit: envelope => withMikeGitHubInstallation(env, async request => {
      await verifyMikeProductionGuards(request, env.GITHUB_APP_ID, reviewed);
      return dynamicGitHubTransport(request, approved).submit(envelope);
    }),
    poll: receipt => withMikeGitHubInstallation(env, request =>
      dynamicGitHubTransport(request, approved).poll(receipt))
  };
}
