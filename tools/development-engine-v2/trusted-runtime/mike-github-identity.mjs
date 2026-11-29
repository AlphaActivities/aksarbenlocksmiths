import { createPrivateKey, sign } from 'node:crypto';
import { Buffer } from 'node:buffer';

const repo = 'AlphaActivities/aksarbenlocksmiths';
const repoId = 1031468590;
const ownerId = 208182325;
const branchRulesetId = 28337329;
const productionGuard = new Set(['creation', 'update', 'deletion', 'non_fast_forward']);
const exclusions = [
  'refs/heads/dev/development-engine-v2',
  'refs/heads/dev/development-engine-v2-results',
  'refs/heads/dev/v2-crm-navigation',
  'refs/heads/preview/cloudflare',
  'refs/heads/qa/development-engine'
].sort();
const positiveId = value => /^[1-9][0-9]{0,14}$/.test(String(value));
const json64 = value => Buffer.from(JSON.stringify(value)).toString('base64url');

export function verifyMikeRuleset(rule, appId, target = 'branch', reviewedRevision) {
  const refNames = rule.conditions?.ref_name;
  // GitHub hides bypass_actors from tokens without ruleset write access.
  // Only the exact owner-reviewed revision may supply that missing evidence.
  const reviewed = reviewedRevision && rule.id === reviewedRevision.id &&
    rule.updated_at === reviewedRevision.updatedAt;
  const actors = rule.bypass_actors;
  const validActors = Array.isArray(actors)
    ? !actors.some(actor => actor.actor_type === 'Integration' && actor.actor_id === Number(appId))
    : actors == null && reviewed;
  if ((reviewedRevision && !reviewed) || rule.target !== target || rule.enforcement !== 'active' ||
      JSON.stringify(refNames?.include) !== '["~ALL"]' ||
      !Array.isArray(refNames?.exclude) || !validActors) {
    throw Error('GitHub ruleset scope or bypass is unsafe or unverifiable');
  }
  const required = target === 'branch' ? productionGuard : ['creation', 'update', 'deletion'];
  const expectedExclusions = target === 'branch' ? exclusions : [];
  if (JSON.stringify([...refNames.exclude].sort()) !== JSON.stringify(expectedExclusions) ||
      !Array.isArray(rule.rules) || ![...required].every(type => rule.rules.some(rule => rule.type === type))) {
    throw Error('Required GitHub ref protections are missing');
  }
}

export async function withMikeGitHubInstallation(env, operation, { fetcher = fetch, now = Date.now() } = {}) {
  const appId = env.GITHUB_APP_ID;
  const installationId = env.GITHUB_APP_INSTALLATION_ID;
  if (!positiveId(appId) || !positiveId(installationId) || !env.GITHUB_APP_PRIVATE_KEY) {
    throw Error('Dedicated Mike GitHub App configuration is missing');
  }

  async function call(path, token, method = 'GET', body) {
    const resp = await fetcher('https://api.github.com' + path, {
      method, redirect: 'manual', signal: AbortSignal.timeout(10_000),
      headers: {
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
        'User-Agent': 'alpha-v2-trusted-runner',
        Authorization: 'Bearer ' + token
      },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
    if (resp.status >= 300 && resp.status < 400) throw Error('GitHub redirect refused');
    if (!resp.ok) throw Error('GitHub identity preflight HTTP ' + resp.status);
    return resp.status === 204 ? null : resp.json();
  }

  const epoch = Math.floor(now / 1000);
  const unsigned = json64({ alg: 'RS256', typ: 'JWT' }) + '.' +
    json64({ iat: epoch - 30, exp: epoch + 120, iss: String(appId) });
  const key = createPrivateKey(env.GITHUB_APP_PRIVATE_KEY);
  const jwt = unsigned + '.' + sign('RSA-SHA256', Buffer.from(unsigned), key).toString('base64url');
  const installationPath = '/app/installations/' + installationId;
  const installation = await call(installationPath, jwt);
  if (installation.app_id !== Number(appId) || installation.account?.id !== ownerId ||
      installation.repository_selection !== 'selected' || installation.suspended_at ||
      installation.permissions?.contents !== 'write' ||
      Object.keys(installation.permissions).some(name => !['contents', 'metadata'].includes(name))) {
    throw Error('GitHub App installation is outside the required scope');
  }

  const access = await call(installationPath + '/access_tokens', jwt, 'POST', {
    repository_ids: [repoId], permissions: { contents: 'write' }
  });
  if (typeof access.token !== 'string' || !access.token) throw Error('Missing installation access token');
  try {
    if (access.permissions?.contents !== 'write' ||
        Object.keys(access.permissions).some(name => !['contents', 'metadata'].includes(name)) ||
        !(Date.parse(access.expires_at) > now && Date.parse(access.expires_at) < now + 3_660_000)) {
      throw Error('Installation access token has an unexpected scope or expiry');
    }
    const repositories = await call('/installation/repositories', access.token);
    if (repositories.total_count !== 1 || repositories.repositories?.[0]?.id !== repoId) {
      throw Error('Installation access token is not limited to Mike');
    }
    return await operation((path, method, body) => call(path, access.token, method, body));
  } finally {
    await call('/installation/token', access.token, 'DELETE');
  }
}

export async function verifyMikeProductionGuards(request, appId, reviewed) {
  const prefix = '/repos/' + repo + '/rulesets';
  const [branch, rulesets] = await Promise.all([
    request(prefix + '/' + branchRulesetId), request(prefix)
  ]);
  verifyMikeRuleset(branch, appId, 'branch', reviewed?.branch);
  if (!Array.isArray(rulesets)) throw Error('GitHub rulesets unavailable');
  const tags = rulesets.filter(rule => rule.target === 'tag' && rule.enforcement === 'active');
  if (tags.length !== 1 || !positiveId(tags[0].id)) throw Error('Mike tag guard is missing or ambiguous');
  verifyMikeRuleset(await request(prefix + '/' + tags[0].id), appId, 'tag', reviewed?.tag);
  return { client: 'mike', branchRulesetId, tagRulesetId: tags[0].id };
}

export function checkMikeGitHubIdentity(env, options) {
  return withMikeGitHubInstallation(env,
    request => verifyMikeProductionGuards(request, env.GITHUB_APP_ID, options?.reviewed), options);
}
