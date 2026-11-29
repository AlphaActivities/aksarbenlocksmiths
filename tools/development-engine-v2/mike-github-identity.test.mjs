import assert from 'node:assert/strict';
import { generateKeyPairSync, verify } from 'node:crypto';
import test from 'node:test';
import { checkMikeGitHubIdentity, verifyMikeRuleset } from './trusted-runtime/mike-github-identity.mjs';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const now = Date.parse('2026-11-29T13:00:00Z');
const repoId = 1031468590;
const env = {
  GITHUB_APP_ID: '123',
  GITHUB_APP_INSTALLATION_ID: '456',
  GITHUB_APP_PRIVATE_KEY: privateKey.export({ format: 'pem', type: 'pkcs8' })
};
const permissions = { contents: 'write', metadata: 'read' };
const branch = {
  target: 'branch', enforcement: 'active',
  conditions: { ref_name: { include: ['~ALL'], exclude: [
    'refs/heads/dev/v2-crm-navigation', 'refs/heads/dev/development-engine-v2',
    'refs/heads/dev/development-engine-v2-results', 'refs/heads/qa/development-engine', 'refs/heads/preview/cloudflare'
  ] } },
  bypass_actors: [{ actor_type: 'RepositoryRole', actor_id: 5 }],
  rules: ['creation', 'update', 'deletion', 'non_fast_forward'].map(type => ({ type }))
};
const tag = { ...branch, target: 'tag', conditions: { ref_name: { include: ['~ALL'], exclude: [] } } };
const installation = { app_id: 123, account: { id: 208182325 }, repository_selection: 'selected', permissions };

function fixture(response) {
  const touched = [];
  const responses = {
    '/app/installations/456': installation,
    '/app/installations/456/access_tokens': {
      token: 'fixture', permissions, expires_at: new Date(now + 3_600_000).toISOString()
    },
    '/installation/repositories': { total_count: 1, repositories: [{ id: repoId }] },
    '/repos/AlphaActivities/aksarbenlocksmiths/rulesets/28337329': branch,
    '/repos/AlphaActivities/aksarbenlocksmiths/rulesets': [{ id: 78, target: 'tag', enforcement: 'active' }],
    '/repos/AlphaActivities/aksarbenlocksmiths/rulesets/78': tag,
    ...response
  };
  return {
    touched,
    fetcher: async (url, options) => {
      const { pathname, hostname } = new URL(url);
      assert.equal(hostname, 'api.github.com');
      assert.equal(options.redirect, 'manual');
      touched.push([options.method, pathname]);
      if (pathname.startsWith('/app/')) {
        const [header, payload, signature] = options.headers.Authorization.slice(7).split('.');
        assert(verify('RSA-SHA256', Buffer.from(header + '.' + payload), publicKey, Buffer.from(signature, 'base64url')));
        assert.equal(JSON.parse(Buffer.from(payload, 'base64url')).iss, '123');
      }
      if (options.method === 'POST') {
        assert.deepEqual(JSON.parse(options.body), { repository_ids: [repoId], permissions: { contents: 'write' } });
      }
      if (options.method === 'DELETE') {
        assert.equal(pathname, '/installation/token');
        return new Response(null, { status: 204 });
      }
      return Response.json(responses[pathname]);
    }
  };
}

test('validates and revokes a short lived Mike-only installation token without writing refs', async () => {
  const api = fixture();
  assert.deepEqual(await checkMikeGitHubIdentity(env, { ...api, now }),
    { client: 'mike', branchRulesetId: 28337329, tagRulesetId: 78 });
  assert.deepEqual(api.touched.filter(([method]) => method !== 'GET'), [
    ['POST', '/app/installations/456/access_tokens'], ['DELETE', '/installation/token']
  ]);
});

test('rejects an app with all repository access or optional permissions', async () => {
  for (const change of [{ repository_selection: 'all' }, { permissions: { ...permissions, administration: 'write' } }]) {
    const api = fixture({ '/app/installations/456': { ...installation, ...change } });
    await assert.rejects(checkMikeGitHubIdentity(env, { ...api, now }), /outside the required scope/);
    assert.equal(api.touched.length, 1);
  }
});

test('fails closed and revokes the token when the App can bypass a production ref guard', async () => {
  const api = fixture({ '/repos/AlphaActivities/aksarbenlocksmiths/rulesets/28337329': {
    ...branch, bypass_actors: [{ actor_type: 'Integration', actor_id: 123 }]
  } });
  await assert.rejects(checkMikeGitHubIdentity(env, { ...api, now }), /bypass/);
  assert.deepEqual(api.touched.at(-1), ['DELETE', '/installation/token']);
});

test('rejects a ruleset with hidden bypass actors or a production exclusion', () => {
  assert.throws(() => verifyMikeRuleset({ ...branch, bypass_actors: undefined }, 123), /unverifiable/);
  const exclude = [...branch.conditions.ref_name.exclude, 'refs/heads/main'];
  assert.throws(() => verifyMikeRuleset({ ...branch, conditions: { ref_name: { include: ['~ALL'], exclude } } }, 123), /protections/);
});

test('refuses redirects without following or forwarding the signed credential', async () => {
  let requests = 0;
  await assert.rejects(checkMikeGitHubIdentity(env, { now, fetcher: async (url, options) => {
    requests++;
    assert.equal(new URL(url).hostname, 'api.github.com');
    assert.equal(options.redirect, 'manual');
    return new Response(null, { status: 307, headers: { location: 'https://example.invalid/' } });
  } }), /GitHub redirect refused/);
  assert.equal(requests, 1);
});

test('accepts hidden bypass metadata only for the exact owner reviewed revision', () => {
  const reviewed = { id: 42, updatedAt: '2026-11-29T13:48:53.979Z' };
  const hidden = { ...branch, id: reviewed.id, updated_at: reviewed.updatedAt, bypass_actors: undefined };
  assert.doesNotThrow(() => verifyMikeRuleset(hidden, 123, 'branch', reviewed));
  assert.throws(() => verifyMikeRuleset({ ...hidden, updated_at: 'different' }, 123, 'branch', reviewed), /unverifiable/);
  assert.throws(() => verifyMikeRuleset({ ...hidden, bypass_actors: [
    { actor_type: 'Integration', actor_id: 123 }
  ] }, 123, 'branch', reviewed), /bypass/);
});
