import { WorkerEntrypoint, WorkflowEntrypoint } from 'cloudflare:workers';
import postgres from 'postgres';
import worker from './trusted-runner.mjs';
import manifest from '../requests/batch-001.json';
import { standaloneInference } from '../standalone-inference.mjs';
import { createPilotInference } from '../pilot-inference.mjs';
import { checkMikeGitHubIdentity } from './mike-github-identity.mjs';
import { pilotLiveGitHub } from './pilot-live-github.mjs';
import { durablePilotQueue } from './pilot-queue.mjs';
import { pilotCandidateDigest } from './pilot-ci-adapter.mjs';
import { runDurablePilot } from './pilot-durable.mjs';

export default worker;

const instanceId = 'batch001-live-20261129-r3';
const verificationId = 'batch001-acceptance-verify-20261129';
// Owner settings showed Repository admin as the sole bypass actor on both revisions.
const reviewed = {
  branch: { id: 28337329, updatedAt: '2026-11-29T13:48:53.979Z' },
  tag: { id: 28337691, updatedAt: '2026-11-29T14:02:20.585Z' }
};
const stagingBase = '571f167bce75dd851b918c5061029f663864f002';
const widths = [390, 820, 1440];
const settings = 'src/admin/Settings.tsx';
const css = 'src/admin/admin.css';
const once = { retries: { limit: 0, delay: '1 second' }, timeout: '60 seconds' };

function proposalInput({ position, base, files, objective }) {
  const rules = {
    3: 'Keep the anchor rule. Append .c1-settings .c1-device-settings .c1-actions > button:first-of-type with border: 2px solid currentColor, border-radius: 10px, font-weight: 700, min-height: 44px. Use that exact selector.',
    4: 'Add registrationPending state. In the enrollment button set it on click and clear with enroll().finally. Show Registering… while pending. Keep the normal two labels and disabled behavior.',
    5: 'Return two edits. Index 0: show the notice only if notice and !data. Index 1: keep the heading, then add the status paragraph from index 0 before edits, gated ONLY by notice. The card renders only with data, so never use !data in index 1.',
    7: 'Return two edits. In index 0 change only the pending label: deviceStatus === "Registered" gets "Refreshing…", otherwise "Registering…". In index 1 use that same test for "Device registration refreshed." or the original full success string.',
  };
  const anchors = {
    3: [[css, /^\.c1-settings \.c1-actions button \{ min-height:44px; \}$/m]],
    4: [[settings, /  const \[busy, setBusy\] = useState\(false\);/],
        [settings, /^ +<button disabled=\{busy \|\| !supported.*\n.*Enable Notifications.*$/m]],
    5: [[settings, /^ +\{notice && <p role="status">\{notice\}<\/p>\}$/m],
        [settings, /^ +<h2 id="device-notifications-title">Device notifications<\/h2>$/m]],
    7: [[settings, /^ +\{registrationPending[^\n]*Enable Notifications[^\n]*$/m],
        [settings, /^ +\}, "This device is registered\. Send a test and confirm that you saw it\."\);$/m]]
  };
  if (!Object.hasOwn(rules, position)) throw Error('Position is not authorized for inference');
  return {
    base, files, objective: objective + '. ' + rules[position],
    anchors: anchors[position].map(([path, pattern]) => ({ path, before: files[path].match(pattern)?.[0] }))
  };
}

async function useDatabase(env, operation) {
  const sql = postgres(env.ALPHA_V2_QUEUE.connectionString,
    { max: 1, prepare: false, fetch_types: false, connect_timeout: 10 });
  try {
    return await operation(sql);
  } finally {
    await sql.end({ timeout: 3 });
  }
}

function verifiedRows(env) {
  return useDatabase(env, sql => sql`select * from engine_v2.pilot001_verified_results() order by task_position`);
}

function scopedGitHub(env) {
  if (env.WORKERS_FREE_CONFIRMED !== '1') throw Error('Batch 001 plan rejected');
  const loadVerifiedBatch = async source => {
      const recorded = await verifiedRows(env);
      const verifiedPositions = recorded.map(row => row.task_position);
      if (JSON.stringify(verifiedPositions) !== '[1,2,3,4,5,6,7,8,9]') {
        throw Error('Batch prerequisites are missing');
      }
      const last = JSON.parse(recorded[8].evidence);
      const qa = last?.evidence?.acceptance;
      if (last?.sha !== source || qa?.position !== 9 || qa.base !== source ||
          qa.status !== 'passed' || JSON.stringify(qa.widths) !== JSON.stringify(widths) || !qa.notificationsPassed) {
        throw Error('No exact cumulative acceptance in the durable queue');
      }
      const live = await git.readCandidateAcceptance({ position: 9, receipt: qa });
      if (live.status !== 'passed' || live.runId !== qa.runId ||
          qa.digest !== await pilotCandidateDigest({})) throw Error('Cumulative acceptance cannot be verified');
      const snapshot = await git.readDevelopment();
      if (snapshot.sha !== source) throw Error('Development moved before staging');
      return {
        sha: source, stagingBase, files: snapshot.files, digest: await pilotCandidateDigest(snapshot.files),
        verifiedPositions, widths, notificationsPassed: true, passed: true
      };
  };
  const git = pilotLiveGitHub(env, loadVerifiedBatch, reviewed);
  return { git, loadVerifiedBatch };
}

// These operations are reachable through the Worker's private loopback binding.
export class PilotGitHubOperations extends WorkerEntrypoint {
  readDevelopment() { return scopedGitHub(this.env).git.readDevelopment(); }
  reusePositionTwo(base) { return scopedGitHub(this.env).git.reusePositionTwo(base); }
  submitCandidate(input) { return scopedGitHub(this.env).git.submitCandidate(input); }
  readCandidateAcceptance(input) { return scopedGitHub(this.env).git.readCandidateAcceptance(input); }
  publishDevelopment(input) { return scopedGitHub(this.env).git.publishDevelopment(input); }
  promoteStaging(input) { return scopedGitHub(this.env).git.promoteStaging(input); }
  readStagingDeployment(input) { return scopedGitHub(this.env).git.readStagingDeployment(input); }
  async readVerifiedAcceptance(source) {
    const { sha, widths, notificationsPassed, passed } = await scopedGitHub(this.env).loadVerifiedBatch(source);
    return { sha, widths, notificationsPassed, passed };
  }
}

export class PilotBatchWorkflow extends WorkflowEntrypoint {
  async run(event, step) {
    const env = this.env;
    const verificationOnly = event.instanceId === verificationId;
    if ((!verificationOnly && event.instanceId !== instanceId) || env.WORKERS_FREE_CONFIRMED !== '1') {
      throw Error('Batch 001 invocation or plan rejected');
    }
    const queue = {
      claimExpected: position => useDatabase(env, sql => durablePilotQueue(sql).claimExpected(position)),
      finish: (claim, result) => useDatabase(env, sql => durablePilotQueue(sql).finish(claim, result))
    };
    const git = this.ctx.exports.PilotGitHubOperations;
    const ports = {
      reusePositionTwo: base => git.reusePositionTwo(base),
      submitCandidate: input => git.submitCandidate(input),
      readCandidateAcceptance: input => git.readCandidateAcceptance(input),
      publishDevelopment: input => git.publishDevelopment(input),
      promoteStaging: input => git.promoteStaging(input),
      readStagingDeployment: input => git.readStagingDeployment(input),
      readVerifiedAcceptance: source => git.readVerifiedAcceptance(source),
      async readDevelopment(position) {
        const [snapshot, recorded] = await Promise.all([git.readDevelopment(), verifiedRows(env)]);
        const previous = recorded.at(-1);
        const evidence = previous && JSON.parse(previous.evidence);
        if (previous?.task_position !== position - 1 ||
            snapshot.sha !== (evidence.publishedSha ?? evidence.sha ?? evidence.candidate)) {
          throw Error('Development does not match the preceding verified assignment');
        }
        return snapshot;
      },
      async verify({ position, sha }) {
        if ((await git.readDevelopment()).sha !== sha) throw Error('Development changed during verification');
        return { sha, passed: true, evidence: { kind: 'exact-development-head', position } };
      },
      propose(input) {
        // One bounded inference call per editing assignment. No retries on model output.
        const inference = standaloneInference({
          account: env.ALPHA_CLOUDFLARE_ACCOUNT, token: env.CLOUDFLARE_API_TOKEN,
          freePlanConfirmed: true
        });
        return createPilotInference(inference)(proposalInput(input));
      }
    };

    const verifiedAcceptance = await step.do('Validate saved position 2 acceptance before claiming', once, async () => {
      const restrictions = await checkMikeGitHubIdentity(env, { reviewed });
      if (restrictions.branchRulesetId !== 28337329 || restrictions.tagRulesetId !== 28337691) {
        throw Error('Expected GitHub production protections changed');
      }
      const snapshot = await ports.readDevelopment(2);
      const { receipt } = await ports.reusePositionTwo(snapshot.sha);
      const acceptance = await ports.readCandidateAcceptance({ position: 2, receipt });
      if (acceptance.status !== 'passed') {
        throw Error('Saved acceptance ' + acceptance.status + ': ' + acceptance.reason);
      }
      return { runId: acceptance.runId, sha: acceptance.sha, base: acceptance.base, digest: acceptance.digest };
    });
    if (verificationOnly) return verifiedAcceptance;
    return runDurablePilot({ manifest, queue, ports, step, firstPosition: 2 });
  }
}

export { DynamicActivationOperations, DynamicActivationWorkflow } from './dynamic-activation-workflow.mjs';
export { Overnight0800V4Workflow } from './overnight-0800-v4-workflow.mjs';

export { MikeEvidenceStorageDiagnostic } from '../mike-evidence-storage-diagnostic-worker.mjs';
