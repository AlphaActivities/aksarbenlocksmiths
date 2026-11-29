import { Buffer } from 'node:buffer';
import { allowedPaths } from '../batch-001-executor.mjs';
import { verifyMikeProductionGuards, withMikeGitHubInstallation } from './mike-github-identity.mjs';
import { pilotCandidateDigest, pilotGitHubAcceptance, validatePilotTestEnvelope } from './pilot-ci-adapter.mjs';
import { publishPilotCandidate, quarantinePath } from './pilot-publisher.mjs';
import { readMikeStagingDeployment } from './pilot-stage-evidence.mjs';
import { pilotStaging } from './pilot-staging-adapter.mjs';

const repo = '/repos/AlphaActivities/aksarbenlocksmiths';
const dev = 'refs/heads/dev/v2-crm-navigation';
const sha = /^[a-f0-9]{40}$/;
const task2 = '6b5297400ee9162ba2e8e542d68159771c9dd167';

async function textAt(request, path, commit) {
  const item = await request(repo + '/contents/' + path + '?ref=' + commit);
  if (item.type !== 'file' || item.encoding !== 'base64' || !sha.test(item.sha ?? '')) {
    throw Error('Exact GitHub source file unavailable');
  }
  return Buffer.from(item.content, 'base64').toString('utf8');
}

export function pilotLiveGitHub(env, loadVerifiedBatch, reviewed) {
  const use = operation => withMikeGitHubInstallation(env, operation);
  const write = operation => use(async request => {
    await verifyMikeProductionGuards(request, env.GITHUB_APP_ID, reviewed);
    return operation(request);
  });
  const staging = request => pilotStaging(request, { loadVerifiedBatch });
  const acceptanceReader = request => pilotGitHubAcceptance(request, request);
  return {
    readDevelopment: () => use(async request => {
      const ref = await request(repo + '/git/ref/heads/dev/v2-crm-navigation');
      if (ref.ref !== dev || !sha.test(ref.object?.sha ?? '')) throw Error('Unexpected development ref');
      const base = ref.object.sha;
      const files = await Promise.all(allowedPaths.map(async path => [path, await textAt(request, path, base)]));
      return { sha:base, files:Object.fromEntries(files) };
    }),

    reusePositionTwo: base => use(async request => {
      const envelope = await validatePilotTestEnvelope(JSON.parse(await textAt(request, quarantinePath, task2)));
      if (envelope.position !== 2 || envelope.base !== base) throw Error('Saved candidate no longer matches position 2 source');
      return { candidate:envelope.files, receipt:{sha:task2,base,digest:envelope.digest} };
    }),

    submitCandidate: input => write(request => pilotGitHubAcceptance(request).submitCandidate(input)),
    readCandidateAcceptance: input => use(request => acceptanceReader(request).readCandidateAcceptance(input)),

    publishDevelopment: ({ base, candidate, acceptance }) => write(async request => {
      const digest = await pilotCandidateDigest(candidate);
      if (acceptance?.status !== 'passed' || acceptance.base !== base || acceptance.digest !== digest ||
          !sha.test(acceptance.sha ?? '') || !Number.isSafeInteger(acceptance.runId)) {
        throw Error('Missing exact GitHub acceptance before development publication');
      }
      const checked = await acceptanceReader(request).readCandidateAcceptance({
        position:acceptance.position, receipt:{ sha:acceptance.sha, base, digest }
      });
      if (checked.status !== 'passed' || checked.runId !== acceptance.runId) {
        throw Error('GitHub acceptance is no longer verifiable');
      }
      const result = await publishPilotCandidate(request, {
        mode:'development',base,candidate,acceptance:{base,digest,passed:true}
      });
      for (const [path, bytes] of Object.entries(candidate)) {
        if (await textAt(request,path,result.sha) !== bytes) throw Error('Published source bytes differ from the accepted candidate');
      }
      return result;
    }),

    promoteStaging: input => write(request => staging(request).promote(input)),
    readStagingDeployment: input => use(request => pilotStaging(null, {
      loadVerifiedBatch,
      readWorkerDeployment: commit => readMikeStagingDeployment(commit, fetch, request)
    }).verify(input))
  };
}
