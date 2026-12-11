const projectUrl = 'https://zkmpjxqalntloinlaxmh.supabase.co';
const bucketName = 'alpha-v2-mike-evidence';
const uuidPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const clientOptions = {auth: {persistSession: false, autoRefreshToken: false, detectSessionInUrl: false}};

function denied(error) {
  return error && ([401, 403, 404].includes(Number(error.statusCode ?? error.status)) ||
    [error.message, error.error].some(value => typeof value === 'string' && /row.level security policy/i.test(value)));
}

// Call only from a private operator workflow. Never return provider errors,
// session objects or bindings to callers, logs or Workflow step results.
export async function verifyMikeEvidenceStorage({env, createClient, probeId}) {
  if (env?.ALPHA_V2_MIKE_EVIDENCE_ENABLED === '1' ||
      env?.ALPHA_V2_MIKE_STORAGE_DIAGNOSTIC_ENABLED !== '1' ||
      !uuidPattern.test(probeId ?? '') ||
      !/^sb_publishable_[a-zA-Z0-9_-]+$/.test(env?.MIKE_EVIDENCE_SUPABASE_KEY ?? '') ||
      !uuidPattern.test(env?.MIKE_EVIDENCE_SUPABASE_USER_ID ?? '')) {
    throw Error('Private storage diagnostic is disabled or misconfigured');
  }
  const authenticated = createClient(projectUrl, env.MIKE_EVIDENCE_SUPABASE_KEY, clientOptions);
  const {data, error} = await authenticated.auth.signInWithPassword({
    email: env.MIKE_EVIDENCE_SUPABASE_EMAIL,
    password: env.MIKE_EVIDENCE_SUPABASE_PASSWORD
  });
  if (error || data?.user?.id !== env.MIKE_EVIDENCE_SUPABASE_USER_ID || !data.session?.access_token) {
    throw Error('Private storage diagnostic authentication failed');
  }
  const storage = authenticated.storage.from(bucketName);
  const anonymous = createClient(projectUrl, env.MIKE_EVIDENCE_SUPABASE_KEY, clientOptions)
    .storage.from(bucketName);
  const options = {contentType: 'application/json', upsert: false};
  for (const assignmentId of ['8019', '8020']) {
    const path = `diagnostics/${probeId}/${assignmentId}.json`;
    const expected = JSON.stringify({kind: 'private-storage-diagnostic', assignmentId, probeId});
    const uploaded = await storage.upload(path, new Blob([expected]), options);
    if (uploaded.error && !['Duplicate', 'The resource already exists', 'Asset already exists'].some(code =>
      uploaded.error.error === code || uploaded.error.message === code)) {
      throw Error('Private diagnostic upload failed');
    }
    const first = await storage.download(path);
    if (first.error || await first.data?.text() !== expected) throw Error('Private diagnostic download differs');
    const overwrite = await storage.upload(path, new Blob(['{}']), {...options, upsert: true});
    if (!denied(overwrite.error)) throw Error('Private diagnostic overwrite denial not verified');
    const second = await storage.download(path);
    if (second.error || await second.data?.text() !== expected) throw Error('Private diagnostic content changed');
    if (!denied((await anonymous.download(path)).error)) throw Error('Anonymous storage read was not denied');
  }
  const forbidden = await storage.upload(`diagnostics/${probeId}/8018.json`, new Blob(['{}']), options);
  if (!denied(forbidden.error)) throw Error('Out-of-scope assignment denial not verified');
  return {authenticated: true, upload: true, download: true, anonymousDenied: true, overwriteDenied: true, outOfScopeDenied: true};
}
