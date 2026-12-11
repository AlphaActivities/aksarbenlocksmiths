import { WorkflowEntrypoint } from 'cloudflare:workers';
import postgres from 'postgres';
import { createClient } from '@supabase/supabase-js';
import { launch } from '@cloudflare/playwright';
import { makeMikeRuntimeProviders } from '../mike-evidence-runtime-providers.mjs';
import { makeMikeEvidenceRuntimeExport } from '../mike-evidence-runtime-export.mjs';

// The caller must supply independently reviewed identities and authorization.
// No default authorization or automatic activation is provided.
export function createMikeEvidenceEntrypoint({acceptedEngineeringSha, signerCommit, reviewed, authorizeEvidence}) {
  return makeMikeEvidenceRuntimeExport(WorkflowEntrypoint, makeMikeRuntimeProviders({
    postgres, createClient, openBrowser: launch, acceptedEngineeringSha,
    signerCommit, reviewed, authorizeEvidence
  }));
}
