import { Buffer } from 'node:buffer';
import { WorkerEntrypoint, WorkflowEntrypoint } from 'cloudflare:workers';
import postgres from 'postgres';
import approved from '../requests/dynamic-browser-smoke-approval.json';
import { validateIntake } from '../dynamic-intake.mjs';
import { dynamicQueue } from './dynamic-queue.mjs';
import { runDynamicAssignment } from './dynamic-assignment.mjs';
import { scopedDynamicGitHub } from './dynamic-live-github.mjs';
import { withMikeGitHubInstallation } from './mike-github-identity.mjs';
import { pilotCandidateDigest } from './pilot-ci-adapter.mjs';

const base = '6a0fd394602146f3de79e955143d5b39c0c14a5b';
const path = 'src/admin/Settings.tsx';
const comment = '\n// Synthetic browser smoke fixture only.\n';
const reviewed = {
  branch: { id: 28337329, updatedAt: '2026-11-29T13:48:53.979Z' },
  tag: { id: 28337691, updatedAt: '2026-11-29T14:02:20.585Z' }
};
const once = { retries: { limit: 0, delay: '1 second' }, timeout: '60 seconds' };

export class DynamicActivationOperations extends WorkerEntrypoint {
  readSource() {
    return withMikeGitHubInstallation(this.env, async request => {
      const file = await request('/repos/AlphaActivities/aksarbenlocksmiths/contents/' + path + '?ref=' + base);
      if (file.type !== 'file' || file.encoding !== 'base64') throw Error('Pinned source unavailable');
      return { sha: base, files: { [path]: Buffer.from(file.content, 'base64').toString('utf8') } };
    });
  }

  submit(envelope) { return scopedDynamicGitHub(this.env, approved, reviewed).submit(envelope); }
  poll(request) { return scopedDynamicGitHub(this.env, approved, reviewed).poll(request); }

  async confirm({ position, base, candidate, receipt }) {
    const digest = await pilotCandidateDigest(candidate);
    const result = await this.poll({ position, base, digest, sha: receipt.sha });
    if (result.state !== 'passed' || result.receipt.runId !== receipt.runId ||
        result.receipt.digest !== digest) throw Error('Activation acceptance changed');
    // The quarantine commit is the smoke output. No application ref is writable here.
    return { verified: true, sha: receipt.sha, digest };
  }
}

export class DynamicActivationWorkflow extends WorkflowEntrypoint {
  async run(event, step) {
    if (this.env.WORKERS_FREE_CONFIRMED !== '1' ||
        event.instanceId !== 'alpha-v2-activation-900-v1') throw Error('Activation invocation rejected');
    const manifest = typeof event.payload === 'string' ? JSON.parse(event.payload) : event.payload;
    validateIntake(manifest, approved);

    const useQueue = async operation => {
      const sql = postgres(this.env.ALPHA_V2_QUEUE.connectionString, {
        max: 1, prepare: false, fetch_types: false, connect_timeout: 10
      });
      try { return await operation(dynamicQueue(sql, approved)); }
      finally { await sql.end({ timeout: 3 }); }
    };
    await step.do('verify provisioned activation manifest', once,
      async () => { await useQueue(queue => queue.submit(manifest)); return true; });
    const git = this.ctx.exports.DynamicActivationOperations;
    return runDynamicAssignment({
      manifest, approved, position: 1, step,
      queue: {
        claimExpected: position => useQueue(queue => queue.claimExpected(position)),
        finish: (claim, result) => useQueue(queue => queue.finish(claim, result))
      },
      transport: { submit: envelope => git.submit(envelope), poll: request => git.poll(request) },
      ports: {
        readDevelopment: () => git.readSource(),
        propose: ({ base, files }) => {
          const source = files[path];
          // Use a short unique anchor to stay within the shared proposal limits.
          const tail = source.slice(-256);
          return { base, edits: [{ path, before: tail, after: tail + comment }] };
        },
        publishAccepted: input => git.confirm(input)
      }
    });
  }
}
