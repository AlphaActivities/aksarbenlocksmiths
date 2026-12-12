import {makeMikeEvidenceBrowser} from '../mike-evidence-browser-runtime.mjs';
import {makeMikeEvidenceRuntimeExport} from '../mike-evidence-runtime-export.mjs';

const sha = /^[a-f0-9]{40}$/;
const iso = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/;
const exact = (value, names) => value !== null && typeof value === 'object' &&
  !Array.isArray(value) && Object.keys(value).sort().join(',') === names;
const ruleset = (value, expectedId) => exact(value, 'id,updatedAt') &&
  value.id === expectedId && typeof value.updatedAt === 'string' && iso.test(value.updatedAt);

export function readMikeLiveReviewConfig(env) {
  if (env?.ALPHA_V2_MIKE_EVIDENCE_ENABLED !== '1') throw Error('Mike evidence execution disabled');
  const input = env.ALPHA_V2_MIKE_EVIDENCE_REVIEW_CONFIG;
  if (typeof input !== 'string' || input.length > 2048) throw Error('Mike reviewed configuration unavailable');
  let config;
  try { config = JSON.parse(input); } catch { throw Error('Mike reviewed configuration invalid'); }
  if (!exact(config, 'candidateAcceptanceSha,reviewed,signerCommit') ||
      typeof config.candidateAcceptanceSha !== 'string' || !sha.test(config.candidateAcceptanceSha) ||
      typeof config.signerCommit !== 'string' || !sha.test(config.signerCommit) ||
      !exact(config.reviewed, 'branch,tag') ||
      !ruleset(config.reviewed.branch, 28337329) || !ruleset(config.reviewed.tag, 28337691)) {
    throw Error('Mike reviewed configuration invalid');
  }
  return config;
}

// The composed runtime loads the exact registered plan, verifies the independent
// Ed25519 signature and revocation ledger, and reauthorizes before/after capture.
// No request payload may substitute the trusted deployment configuration.
export function makeMikeLiveEvidenceExport({WorkflowEntrypoint, postgres, createClient, openBrowser, fetcher = fetch}) {
  if ([WorkflowEntrypoint,postgres,createClient,openBrowser,fetcher].some(fn => typeof fn !== 'function')) {
    throw TypeError('Private Mike runtime dependencies required');
  }
  return makeMikeEvidenceRuntimeExport(WorkflowEntrypoint, async env => {
    const {candidateAcceptanceSha, signerCommit, reviewed} = readMikeLiveReviewConfig(env);
    return {
      postgres, createClient, fetcher, reviewed, signerCommit,
      acceptedEngineeringSha: candidateAcceptanceSha,
      browser: makeMikeEvidenceBrowser(env, openBrowser)
    };
  });
}
