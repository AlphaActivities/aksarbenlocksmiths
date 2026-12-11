import {WorkflowEntrypoint} from 'cloudflare:workers';
import {verifyMikeEvidenceStorage} from './mike-evidence-storage-diagnostic.mjs';
import {makeDiagnosticSupabaseClient} from './mike-evidence-storage-diagnostic-transport.mjs';

export class MikeEvidenceStorageDiagnostic extends WorkflowEntrypoint {
  async run(event, step) {
    const probeId = event.payload?.probeId;
    if (event.instanceId !== `mike-evidence-diagnostic-${probeId}`) {
      throw Error('Storage diagnostic instance does not match its probe');
    }
    return step.do('Verify isolated Mike storage access', {
      retries: {limit: 0, delay: '1 second'},
      timeout: '45 seconds'
    }, () => verifyMikeEvidenceStorage({
      env: this.env, createClient: makeDiagnosticSupabaseClient, probeId
    }));
  }
}
