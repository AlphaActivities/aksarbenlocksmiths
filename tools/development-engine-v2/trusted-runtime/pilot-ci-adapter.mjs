import { Buffer } from 'node:buffer';
import { allowedPaths } from '../batch-001-executor.mjs';
import { publishPilotCandidate, quarantinePath } from './pilot-publisher.mjs';

const repo = '/repos/AlphaActivities/aksarbenlocksmiths';
const headRef = 'refs/heads/dev/development-engine-v2-results';
const sha = /^[a-f0-9]{40}$/;
const context = 'alpha-v2/batch-001-browser';

export async function pilotCandidateDigest(files) {
  const entries = Object.entries(files).sort(([a], [b]) => a.localeCompare(b));
  return Array.from(new Uint8Array(await crypto.subtle.digest(
    'SHA-256', new TextEncoder().encode(JSON.stringify(entries))
  )), b => b.toString(16).padStart(2, '0')).join('');
}

export async function validatePilotTestEnvelope(envelope) {
  const files = Object.entries(envelope?.files ?? {});
  if (envelope?.kind !== 'alpha-v2-batch-001-test' || envelope.batchId !== '001' ||
      envelope.client !== 'mike' || !Number.isInteger(envelope.position) ||
      envelope.position < 2 || envelope.position > 9 || !sha.test(envelope.base ?? '') ||
      ([6,8,9].includes(envelope.position) ? files.length > 0 : !files.length) || files.some(([path, value]) => !allowedPaths.includes(path) ||
        typeof value !== 'string' || !value.trim() || value.length > 64000) ||
      envelope.digest !== await pilotCandidateDigest(envelope.files)) {
    throw Error('Invalid Batch 001 test envelope');
  }
  return envelope;
}

export function pilotGitHubAcceptance(request, readStatus = readPublicAcceptanceEvidence) {
  return {
    async submitCandidate({ position, base, candidate, digest }) {
      const envelope = await validatePilotTestEnvelope({
        kind: 'alpha-v2-batch-001-test', batchId: '001', client: 'mike', position, base, digest, files: candidate
      });
      const [head, source] = await Promise.all([
        request(repo + '/git/ref/heads/dev/development-engine-v2-results'),
        request(repo + '/git/ref/heads/dev/v2-crm-navigation')
      ]);
      if (head.ref !== headRef || !sha.test(head.object?.sha ?? '') ||
          source.ref !== 'refs/heads/dev/v2-crm-navigation' || source.object?.sha !== base) {
        throw Error('Candidate source or quarantine ref changed');
      }
      const envelopeBase = head.object.sha;
      const manifest = { [quarantinePath]: JSON.stringify(envelope) + '\n' };
      // A visible exact envelope can survive an interrupted submission acknowledgement.
      const existing = await request(repo + '/contents/' + quarantinePath + '?ref=' + envelopeBase);
      if (existing.type !== 'file' || existing.encoding !== 'base64' || !sha.test(existing.sha ?? '')) {
        throw Error('Invalid quarantine head envelope');
      }
      const previous = JSON.parse(Buffer.from(existing.content, 'base64').toString('utf8'));
      if (previous.position === position && previous.base === base && previous.digest === digest) {
        await validatePilotTestEnvelope(previous);
        return { sha: envelopeBase, base, digest };
      }
      // The results branch receives only inert JSON. The tested product files
      // do not land on the development branch until exact test evidence returns.
      const published = await publishPilotCandidate(request, {
        mode: 'quarantine', base: envelopeBase, candidate: manifest,
        acceptance: { base: envelopeBase, digest: await pilotCandidateDigest(manifest), passed: true }
      });
      return { sha: published.sha, base, digest };
    },

    async readCandidateAcceptance({ position, receipt }) {
      if (!sha.test(receipt?.sha ?? '') || !sha.test(receipt?.base ?? '') ||
          !/^[a-f0-9]{64}$/.test(receipt?.digest ?? '')) throw Error('Invalid candidate receipt');
      const statuses = await readStatus(repo + '/commits/' + receipt.sha + '/statuses?per_page=50');
      if (statuses === null) return { status: 'pending', reason: 'commit-status-endpoint-temporary' };
      if (!Array.isArray(statuses)) throw Error('GitHub acceptance response unavailable');
      const status = statuses.find(s => s.context === context && s.creator?.login === 'github-actions[bot]');
      if (!status) return { status: 'pending', reason: 'matching-commit-status-missing' };
      if (status.state === 'pending') return { status: 'pending', reason: 'commit-status-pending' };
      if (status.state !== 'success') return { status: 'failed', reason: 'commit-status-rejected' };
      const run = /^https:\/\/github\.com\/AlphaActivities\/aksarbenlocksmiths\/actions\/runs\/([1-9][0-9]*)$/.exec(status.target_url ?? '');
      if (!run || !Number.isSafeInteger(Number(run[1])) ||
          status.description !== 'Batch 001 position ' + position + ' passed') return { status: 'failed', reason: 'commit-status-identity-mismatch' };
      const execution = await readStatus(repo + '/actions/runs/' + run[1]);
      if (execution === null) return { status: 'pending', reason: 'actions-endpoint-temporary' };
      if (!execution || typeof execution.status !== 'string') throw Error('Invalid GitHub Actions evidence response');
      if (execution.status !== 'completed') return { status: 'pending', reason: 'actions-run-pending' };
      if (execution.id !== Number(run[1]) || execution.head_sha !== receipt.sha ||
          execution.head_branch !== 'dev/development-engine-v2-results' ||
          execution.path !== '.github/workflows/alpha-v2-pilot-browser.yml' ||
          execution.event !== 'push' || execution.conclusion !== 'success' ||
          execution.repository?.full_name !== 'AlphaActivities/aksarbenlocksmiths') {
        return { status: 'failed', reason: 'actions-run-evidence-mismatch' };
      }
      return { ...receipt, status: 'passed', position, runId: Number(run[1]), widths: [390,820,1440],
        notificationsPassed: true, evidence: status.target_url };
    }
  };
}

async function readPublicAcceptanceEvidence(path) {
  if (!path.startsWith(repo + '/')) throw Error('Outside approval evidence scope');
  const response = await fetch('https://api.github.com' + path, {
    redirect:'manual', signal:AbortSignal.timeout(10_000),
    headers:{ Accept:'application/vnd.github+json', 'User-Agent':'alpha-v2-trusted-runner' }
  });
  if (response.status === 403 || response.status === 429 || response.status >= 500) return null;
  if (!response.ok) throw Error('GitHub acceptance evidence unavailable');
  return response.json();
}
