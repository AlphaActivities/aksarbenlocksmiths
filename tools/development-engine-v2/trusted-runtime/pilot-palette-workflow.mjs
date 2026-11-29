import { WorkflowEntrypoint } from 'cloudflare:workers';
import postgres from 'postgres';
import worker from './trusted-runner.mjs';
import { withMikeGitHubInstallation } from './mike-github-identity.mjs';
import { pilotQueue } from './pilot-queue.mjs';

export default worker;

const repo = '/repos/AlphaActivities/aksarbenlocksmiths';
const candidate = '00dfa1f09a8329a9866d802066fd3d36d59f9dea';
const staging = '5ed2233feaf63fb348a1ecb05ca41d2290d67a2c';
const css = 'b4d8802a3cd82b41686429d3e1bc7c1cd1a5d94e';

export class PilotPaletteWorkflow extends WorkflowEntrypoint {
  async run(event, step) {
    if (event.instanceId !== 'batch001-position1-palette' || this.env.WORKERS_FREE_CONFIRMED !== '1') {
      throw Error('Unexpected palette workflow invocation');
    }
    const evidence = await step.do('Verify actual candidate and staging palette', {
      retries: { limit: 0, delay: '1 second' }, timeout: '45 seconds'
    }, async () => withMikeGitHubInstallation(this.env, async request => {
      const [dev, preview] = await Promise.all([
        request(repo + '/git/ref/heads/dev/v2-crm-navigation'),
        request(repo + '/git/ref/heads/preview/cloudflare')
      ]);
      if (dev.object?.sha !== candidate || preview.object?.sha !== staging) throw Error('Palette bases changed');
      const [a, b] = await Promise.all([candidate, staging].map(sha =>
        request(repo + '/contents/src/admin/admin.css?ref=' + sha)));
      if (a.sha !== css || b.sha !== css) throw Error('Palette does not match approved staging');
      return { kind:'exact-palette-snapshot', candidate, staging, stylesheetBlob:css, candidateRun:46285516292 };
    }));
    return step.do('Complete only Batch 001 position 1', {
      retries: { limit: 0, delay: '1 second' }, timeout: '30 seconds'
    }, async () => {
      const sql = postgres(this.env.ALPHA_V2_QUEUE.connectionString,
        { max:1, prepare:false, fetch_types:false, connect_timeout:10 });
      try {
        return await sql.begin(async tx => {
          await tx`set local statement_timeout = '6s'`;
          const q = pilotQueue(tx);
          const claim = await q.claim('001','mike');
          // An earlier success or another active runner must never consume position 2.
          if (claim?.position !== 1) throw Error('Position 1 is not available');
          await q.finish(claim, {status:'verified', evidence:JSON.stringify(evidence)});
          return {position:1,status:'verified'};
        });
      } finally { await sql.end({timeout:3}); }
    });
  }
}
