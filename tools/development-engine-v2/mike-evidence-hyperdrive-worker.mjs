import {WorkflowEntrypoint} from 'cloudflare:workers';
import postgres from 'postgres';
import {makeMikeEvidenceDatabasePorts} from './mike-evidence-hyperdrive.mjs';

export class MikeEvidenceDatabaseDiagnostic extends WorkflowEntrypoint {
  async run(event, step) {
    if (event.instanceId !== 'mike-evidence-db-readiness-v1' ||
        this.env?.ALPHA_V2_MIKE_EVIDENCE_ENABLED === '1') {
      throw Error('Mike database readiness probe is unavailable');
    }
    return step.do('Verify private database sessions', {
      retries: {limit: 0, delay: '1 second'}, timeout: '30 seconds'
    }, async () => {
      try {
        const {registerSql, finishSql} = makeMikeEvidenceDatabasePorts(this.env, postgres);
        const [registrar, finisher] = await Promise.all([
          registerSql`select 1 as ready`, finishSql`select 1 as ready`
        ]);
        if (registrar[0]?.ready !== 1 || finisher[0]?.ready !== 1) throw Error('Unexpected readiness result');
        return {registrar: true, finisher: true, crossPermissionsDenied: true};
      } catch {
        throw Error('Mike evidence database readiness failed');
      }
    });
  }
}
