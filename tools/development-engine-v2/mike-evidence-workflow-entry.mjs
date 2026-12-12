import {runRegisteredMikeEvidence} from './mike-evidence-runtime.mjs';

// Composition boundary: concrete private ports must be supplied by the trusted Worker.
export function makeMikeEvidenceWorkflowEntry(WorkflowEntrypoint, createPorts) {
  if (typeof WorkflowEntrypoint !== 'function' || typeof createPorts !== 'function') {
    throw new TypeError('Trusted Workflow dependencies required');
  }
  return class MikeEvidenceWorkflow extends WorkflowEntrypoint {
    async run(event, step) {
      if (this.env?.ALPHA_V2_MIKE_EVIDENCE_ENABLED !== '1') {
        throw Error('Mike evidence execution disabled');
      }
      const ports = await createPorts(this.env);
      for (const name of ['loadAuthorizedPlan','createClient','finishSql','authorizeEvidence','readDeployment','promote']) {
        if (typeof ports?.[name] !== 'function') throw Error('Missing trusted port: ' + name);
      }
      if (!ports.browser) throw Error('Missing private browser port');
      return runRegisteredMikeEvidence({event, step, env: this.env, ports});
    }
  };
}
