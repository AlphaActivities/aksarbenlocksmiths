import {WorkflowEntrypoint} from 'cloudflare:workers';
import postgres from 'postgres';
import {createClient} from '@supabase/supabase-js';
import {launch} from '@cloudflare/playwright';
import {makeMikeLiveEvidenceExport} from './mike-evidence-live-config.mjs';

// Additive Worker export. Importing this module never opens providers or launches a run.
export const MikeEvidenceWorkflow = makeMikeLiveEvidenceExport({
  WorkflowEntrypoint, postgres, createClient, openBrowser: launch
});
