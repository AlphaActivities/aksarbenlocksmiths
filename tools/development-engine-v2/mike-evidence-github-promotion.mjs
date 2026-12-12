const repository = 'AlphaActivities/aksarbenlocksmiths';
const branch = 'preview/cloudflare';
const api = '/repos/' + repository;
const refPath = api + '/git/ref/heads/' + branch;
const updatePath = api + '/git/refs/heads/' + branch;
const sha = /^[a-f0-9]{40}$/;

// request is the trusted, repository-scoped GitHub installation transport.
// A signed candidate must already be a direct child of the signed staging base.
export function makeMikeGitHubPromotion({request, verifyPrivateStagingGuards}) {
  if (typeof request !== 'function' || typeof verifyPrivateStagingGuards !== 'function') {
    throw Error('Private staging GitHub installation required');
  }
  function check(operation) {
    if (operation?.repository !== repository || operation.branch !== branch ||
        !/^(8019|8020):[a-f0-9]{64}$/.test(operation.operationKey ?? '') ||
        !sha.test(operation.expectedBase ?? '') || !sha.test(operation.candidateSha ?? '') ||
        operation.expectedBase === operation.candidateSha) throw Error('Mike staging operation denied');
  }
  async function head() {
    const result = await request(refPath);
    if (result?.ref !== 'refs/heads/' + branch || !sha.test(result.object?.sha ?? '')) {
      throw Error('Private staging ref unavailable');
    }
    return result.object.sha;
  }
  async function checkCandidate(operation) {
    const candidate = await request(api + '/commits/' + operation.candidateSha);
    if (candidate?.sha !== operation.candidateSha || candidate.parents?.length !== 1 ||
        candidate.parents[0]?.sha !== operation.expectedBase || candidate.files?.length !== 1 ||
        candidate.files[0]?.filename !== 'src/admin/admin.css' || candidate.files[0]?.status !== 'modified') {
      throw Error('Candidate is not the signed staging child');
    }
  }
  const receipt = operation => ({operationKey: operation.operationKey, baseCommit: operation.expectedBase,
    candidateSha: operation.candidateSha, commit: operation.candidateSha});
  return {
    async readPromotion(operation) {
      check(operation);
      if (await head() !== operation.candidateSha) return null;
      await checkCandidate(operation);
      return receipt(operation);
    },
    async promoteIfCurrent(operation) {
      check(operation);
      if (await verifyPrivateStagingGuards() !== true) throw Error('Private staging protections unverified');
      await checkCandidate(operation);
      if (await head() !== operation.expectedBase) throw Error('Signed private staging base changed');
      const updated = await request(updatePath, {method: 'PATCH', body: {
        sha: operation.candidateSha, force: false
      }});
      if (updated?.ref !== 'refs/heads/' + branch || updated.object?.sha !== operation.candidateSha ||
          await head() !== operation.candidateSha) throw Error('Private staging promotion needs reconciliation');
      return receipt(operation);
    }
  };
}

const acceptanceWorkflowId = 449334597;
const stagingContext = 'alpha-v2/mike-private-staging';
const version = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

// Read authenticated GitHub metadata and independently verify live Worker identity.
export function makeMikeDeploymentEvidence({request, acceptedEngineeringSha, readActiveWorker, checkPrivateAccess}) {
  if (!sha.test(acceptedEngineeringSha ?? '') ||
      [request, readActiveWorker, checkPrivateAccess].some(port => typeof port !== 'function')) {
    throw Error('Trusted Mike deployment evidence providers required');
  }
  return {
    async readAcceptedCandidate({operationKey, candidateSha, expectedBase, runId}) {
      const assignmentId = operationKey.split(':')[0];
      if (!['8019','8020'].includes(assignmentId) || !sha.test(candidateSha) || !sha.test(expectedBase) ||
          !Number.isSafeInteger(runId) || runId < 1) return null;
      const runPath = api + '/actions/runs/' + runId;
      const run = await request(runPath);
      if (run?.id !== runId || run.workflow_id !== acceptanceWorkflowId ||
          run.head_sha !== acceptedEngineeringSha || run.event !== 'pull_request' ||
          run.status !== 'completed' || run.conclusion !== 'success') return null;
      const evidence = await request(runPath + '/jobs?per_page=100');
      const job = evidence?.jobs?.find(item => item.name === `verify-mike-candidates (${assignmentId}, ${candidateSha})`);
      if (job?.conclusion !== 'success' ||
          !job.steps?.some(step => step.name === 'Independently verify immutable Mike queue candidate in Chromium' &&
            step.conclusion === 'success')) return null;
      return {verified: true, candidateSha, baseCommit: expectedBase, runId};
    },
    async readDeployment({repository: targetRepo, branch: targetBranch, commit}) {
      if (targetRepo !== repository || targetBranch !== branch || !sha.test(commit ?? '')) return null;
      const statuses = await request(api + '/commits/' + commit + '/statuses?per_page=100');
      const status = Array.isArray(statuses) && statuses.find(item => item.context === stagingContext);
      if (!status || status.state !== 'success') return null;
      const pieces = status.description?.split(' ');
      const deployedVersion = pieces?.[1];
      const runPrefix = 'https://github.com/' + repository + '/actions/runs/';
      if (pieces?.length !== 3 || pieces[0] !== 'aksarben-admin-review' ||
          pieces[2] !== 'access=required' || !version.test(deployedVersion ?? '') ||
          !status.target_url?.startsWith(runPrefix)) return null;
      const id = status.target_url.slice(runPrefix.length);
      if (!/^\d+$/.test(id) || !Number.isSafeInteger(Number(id))) return null;
      const run = await request(api + '/actions/runs/' + id);
      if (run?.id !== Number(id) || run.head_sha !== commit || run.head_branch !== branch ||
          run.path !== '.github/workflows/cloudflare-staging.yml' ||
          run.status !== 'completed' || run.conclusion !== 'success') return null;
      const active = await readActiveWorker('aksarben-admin-review');
      if (active?.version !== deployedVersion || active.percentage !== 100 ||
          await checkPrivateAccess() !== true) return null;
      return {verified: true, commit, version: deployedVersion, stagingRunId: Number(id)};
    }
  };
}
