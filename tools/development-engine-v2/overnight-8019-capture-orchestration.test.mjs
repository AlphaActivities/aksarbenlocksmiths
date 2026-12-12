import assert from 'node:assert/strict';
import test from 'node:test';
import {capture8019PrivateEvidence} from './overnight-8019-capture-orchestration.mjs';

const revision = digit => ({commit: digit.repeat(40), version: `00000000-0000-0000-0000-00000000000${digit}`});
const request = {before: revision('1'), after: revision('2'), candidateSha: '3'.repeat(40), browserRunId: 4, stagingRunId: 5};
const png = width => {
  const bytes = Buffer.alloc(100);
  bytes.set([137,80,78,71,13,10,26,10]);
  bytes.writeUInt32BE(width, 16);
  return bytes;
};

test('authorizes the exact revisions, validates all six captures and retains one private bundle', async () => {
  const actions = [];
  const result = await capture8019PrivateEvidence(request, {
    authorize: async scope => {actions.push('authorize'); assert.deepEqual(scope.before, request.before); return true;},
    capture: async ({phase, viewport, commit, version}) => {
      actions.push(`${phase}:${viewport}`);
      return {commit, version, privateAccessVerified: true, bytes: png(viewport)};
    },
    retain: async ({manifest, images, receipt}) => {
      actions.push('retain');
      assert.equal(images.size, 6);
      assert.equal(receipt.verified, true);
      return {visualEvidenceDigest: manifest.visualEvidenceDigest, private: true};
    }
  });
  assert.deepEqual(actions, ['authorize', 'before:390', 'before:820', 'before:1440', 'after:390', 'after:820', 'after:1440', 'retain']);
  assert.equal(result.receipt.captures.length, 6);
});

test('denied authorization prevents browser access and retention', async () => {
  await assert.rejects(capture8019PrivateEvidence(request, {
    authorize: async () => false,
    capture: assert.fail,
    retain: assert.fail
  }), /authorization denied/);
});

test('a stale staging revision or incorrect screenshot width prevents retention', async () => {
  for (const staleRevision of [true, false]) {
    await assert.rejects(capture8019PrivateEvidence(request, {
      authorize: async () => true,
      capture: async ({commit, version, viewport}) => ({
        commit, version: staleRevision ? request.after.version : version,
        privateAccessVerified: true, bytes: png(viewport + 1)
      }),
      retain: assert.fail
    }), staleRevision ? /expected private staging revision/ : /viewport differs/);
  }
});

test('browser adapter admits only fixture and staged assets and rechecks identity', async () => {
  const {make8019PrivateBrowserCapture} = await import('./overnight-8019-private-browser.mjs');
  const {commit, version} = request.before;
  const actions = [];
  let handleRequest;
  const context = {
    routeWebSocket: async (_pattern, handler) => handler({close: () => actions.push('socket closed')}),
    route: async (_pattern, handler) => {handleRequest = handler;},
    newPage: async () => ({
      goto: async () => ({status: () => 200}),
      url: () => 'https://alpha-v2-visual-fixture.invalid/admin/queue',
      locator: () => ({first: () => ({waitFor: async () => {}})}),
      screenshot: async () => png(390)
    }),
    close: async () => actions.push('closed')
  };
  const capture = make8019PrivateBrowserCapture({
    browser: {newContext: async () => context},
    readDeployment: async () => ({
      receipt: {state: 'verified', sha: commit, version},
      readAsset: async path => {actions.push(path); return {type: 'text/html', body: Buffer.from('page')};},
      verifyVersion: async () => actions.push('version checked')
    })
  });
  assert.equal((await capture({viewport: 390, commit, version})).privateAccessVerified, true);
  for (const url of [
    'https://example.invalid/admin/queue',
    'https://alpha-v2-visual-fixture.invalid/api/crm/other',
    'https://alpha-v2-visual-fixture.invalid/admin/queue'
  ]) {
    await handleRequest({
      request: () => ({method: () => 'GET', url: () => url}),
      abort: async () => actions.push('blocked'),
      fulfill: async () => actions.push('fulfilled')
    });
  }
  assert.deepEqual(actions, ['socket closed', 'version checked', 'closed', 'blocked', 'blocked', '/admin/index.html', 'fulfilled']);
});

test('private retention resumes after a partial write and rejects conflicting receipts', async () => {
  const {make8019PrivateRetention} = await import('./overnight-8019-private-retention.mjs');
  const objects = new Map();
  let writes = 0;
  let interrupt = true;
  const retain = make8019PrivateRetention({
    get: async key => objects.has(key) ? {text: async () => objects.get(key), arrayBuffer: async () => Uint8Array.from(objects.get(key)).buffer} : null,
    put: async (key, value, options) => {
      assert.equal(options.onlyIf.etagDoesNotMatch, '*');
      writes += 1;
      if (interrupt && writes === 2) throw Error('interrupted upload');
      if (objects.has(key)) return null;
      objects.set(key, value);
      return {};
    }
  });
  const ports = {
    authorize: async () => true,
    capture: async ({viewport, commit, version}) => ({commit, version, privateAccessVerified: true, bytes: png(viewport)}),
    retain
  };
  await assert.rejects(capture8019PrivateEvidence(request, ports), /interrupted upload/);
  assert.equal([...objects.keys()].some(key => key.endsWith('receipt.json')), false);
  interrupt = false;
  const completed = await capture8019PrivateEvidence(request, ports);
  const completedWrites = writes;
  assert.deepEqual(await capture8019PrivateEvidence(request, ports), completed);
  assert.equal(writes, completedWrites);
  await assert.rejects(capture8019PrivateEvidence({...request, browserRunId: 9}, ports), /Conflicting private evidence receipt/);
});

test('private runner captures both revisions and stores the validated receipt using the real adapters', async () => {
  const {make8019PrivateEvidenceRunner} = await import('./overnight-8019-private-runner.mjs');
  const objects = new Map();
  const revisions = [];
  let activeVersion = request.before.version;
  const run = make8019PrivateEvidenceRunner({
    authorize: async scope => scope.assignmentId === '8019',
    readDeployment: async (commit, version) => version !== activeVersion ? null : ({
      receipt: {state: 'verified', sha: commit, version},
      readAsset: async () => {throw Error('Unused by the fixture browser');},
      verifyVersion: async () => revisions.push(version)
    }),
    browser: {newContext: async ({viewport}) => ({
      routeWebSocket: async () => {},
      route: async () => {},
      close: async () => {},
      newPage: async () => ({
        goto: async () => ({status: () => 200}),
        url: () => 'https://alpha-v2-visual-fixture.invalid/admin/queue',
        locator: () => ({first: () => ({waitFor: async () => {}})}),
        screenshot: async () => png(viewport.width)
      })
    })},
    bucket: {
      get: async key => {
        if (!objects.has(key)) return null;
        const {value, options} = objects.get(key);
        return {text: async () => value, arrayBuffer: async () => Uint8Array.from(value).buffer,
          customMetadata: options.customMetadata};
      },
      put: async (key, value, options) => {
        if (objects.has(key)) return null;
        objects.set(key, {value, options});
        return {};
      }
    }
  });
  await assert.rejects(run(request), /checkpoint missing/);
  await run.captureBefore(request.before);
  activeVersion = request.after.version;
  await run.captureBefore(request.before);
  const result = await run(request);
  assert.deepEqual(revisions, [
    ...Array(3).fill(request.before.version), ...Array(3).fill(request.after.version)
  ]);
  const receipt = JSON.parse(objects.get('alpha-v2/private-evidence/8019/receipt.json').value);
  assert.equal(receipt.visualEvidenceDigest, result.visualEvidenceDigest);
  assert.equal(receipt.captures.length, 6);
  for (const capture of receipt.captures) assert.ok(objects.has(capture.objectKey));
});

test('durable workflow resumes evidence after promotion without repeating prior steps', async () => {
  const {run8019Workflow} = await import('./overnight-8019-workflow.mjs');
  const completed = new Map();
  const calls = [];
  let interrupt = true;
  const digest = 'a'.repeat(64);
  const evidence = Object.assign(async () => {
    calls.push('evidence');
    if (interrupt) throw Error('browser interrupted');
    return {receipt: {verified: true}, visualEvidenceDigest: digest};
  }, {captureBefore: async () => calls.push('before')});
  const ports = {
    step: {do: async (name, options, callback) => {
      const action = typeof options === 'function' ? options : callback;
      assert.equal(typeof action, 'function');
      if (name.includes('load independently authorized plan')) assert.equal(options.retries.limit, 2);
      if (name.includes('promote and verify private staging')) assert.equal(options.retries.limit, 0);
      if (!completed.has(name)) completed.set(name, await action());
      return completed.get(name);
    }},
    loadAuthorizedPlan: async () => ({
      assignmentId: '8019', client: 'mike', productionAllowed: false, customerDataAccess: false,
      additionalSpendCents: 0, before: request.before, candidateSha: request.candidateSha, browserRunId: 4
    }),
    evidence,
    promote: async () => {
      calls.push('promote');
      return {...request.after, verified: true, candidateSha: request.candidateSha, stagingRunId: 5};
    },
    complete: async input => {
      calls.push('complete');
      return {assignmentId: '8019', status: 'verified', visualEvidenceDigest: input.visualEvidenceDigest};
    }
  };
  await assert.rejects(run8019Workflow(ports), /browser interrupted/);
  interrupt = false;
  assert.equal((await run8019Workflow(ports)).status, 'verified');
  assert.deepEqual(calls, ['before', 'promote', 'evidence', 'evidence', 'complete']);
});

test('completion writer checks the retained receipt before writing to PostgreSQL', async () => {
  const {make8019PostgresCompletion} = await import('./overnight-8019-completion-postgres.mjs');
  const digest = 'a'.repeat(64);
  const saved = {
    assignmentId: '8019', verified: true, visualEvidenceDigest: digest,
    before: request.before, after: request.after, candidateSha: request.candidateSha,
    browserRunId: request.browserRunId, stagingRunId: request.stagingRunId, captures: Array(6)
  };
  let writes = 0;
  const complete = make8019PostgresCompletion({
    bucket: {get: async () => ({json: async () => saved})},
    sql: async (_query, assignmentId, actualDigest, key, manifest, lease) => {
      assert.equal(assignmentId, '8019');
      writes++;
      assert.equal(actualDigest, digest);
      assert.equal(manifest, 'c'.repeat(64));
      assert.equal(lease, request.before.version);
      assert.equal(key, 'alpha-v2/private-evidence/8019/receipt.json');
      return [{completion: {assignmentId: '8019', status: 'verified'}}];
    }
  });
  const input = {
    plan: {...request, assignmentId: '8019', manifestDigest: 'c'.repeat(64), lease: request.before.version},
    after: {...request.after, stagingRunId: request.stagingRunId},
    receipt: {verified: true}, visualEvidenceDigest: digest
  };
  await assert.rejects(complete({...input, after: request.before}), /differs/);
  assert.equal(writes, 0);
  assert.equal((await complete(input)).status, 'verified');
  assert.equal(writes, 1);
});

test('intake retries dispatch against the same registration without exposing the lease', async () => {
  const {submit8019} = await import('./overnight-8019-intake.mjs');
  const manifestDigest = 'c'.repeat(64);
  const instanceId = 'alpha-v2-8019-' + manifestDigest;
  const lease = request.before.version;
  let dispatches = 0;
  const input = {
    request: {},
    authorize: async () => ({
      client: 'mike', assignmentId: '8019', manifestDigest, signerCommit: 'd'.repeat(40),
      productionAllowed: false, customerDataAccess: false, additionalSpendCents: 0
    }),
    sql: async () => [{registration: {assignmentId: '8019', manifestDigest, instanceId, lease}}],
    workflows: {createOrGet: async ({id, params}) => {
      assert.equal(id, instanceId);
      assert.equal(params.lease, lease);
      if (++dispatches === 1) throw Error('dispatch interrupted');
      return {id};
    }}
  };
  await assert.rejects(submit8019(input), /dispatch interrupted/);
  assert.deepEqual(await submit8019(input), {assignmentId: '8019', instanceId, status: 'submitted'});
  await assert.rejects(submit8019({...input, authorize: async () => null, sql: assert.fail}), /authorization denied/);
});

test('Supabase private storage preserves baseline metadata with create only uploads', async () => {
  const {createHash} = await import('node:crypto');
  const {make8019SupabaseStorage} = await import('./overnight-8019-supabase-storage.mjs');
  const bytes = png(390);
  let stored;
  const bucket = make8019SupabaseStorage({
    async upload(_path, body, options) {
      assert.equal(options.upsert, false);
      if (stored) return {error: {error: 'Duplicate'}};
      stored = new Blob([body]);
      return {data: {}};
    },
    async download() {
      return stored ? {data: stored} : {error: {statusCode: '404'}};
    }
  });
  const key = `alpha-v2/private-evidence/8019/before/${request.before.commit}/${request.before.version}/390.png`;
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const options = {onlyIf: {etagDoesNotMatch: '*'}, customMetadata: {sha256}};
  assert.equal(await bucket.get(key), null);
  await bucket.put(key, bytes, options);
  assert.equal(await bucket.put(key, bytes, options), null);
  const saved = await bucket.get(key);
  assert.equal(saved.customMetadata.sha256, sha256);
  assert.deepEqual(Buffer.from(await saved.arrayBuffer()), bytes);
  await assert.rejects(bucket.get('another-client/receipt.json'), /path denied/);
});

test('runner storage session pins the project, bucket and dedicated authenticated user', async () => {
  const {open8019StorageSession} = await import('./overnight-8019-storage-session.mjs');
  const userId = request.before.version;
  let bucket;
  const client = {
    auth: {signInWithPassword: async () => ({data: {user: {id: userId}, session: {access_token: 'fixture'}}})},
    storage: {from: name => {
      bucket = name;
      return {upload: async () => {}, download: async () => ({error: {statusCode: '404'}})};
    }}
  };
  const input = {
    userId, email: 'runner@example.invalid', password: 'fixture', publishableKey: 'sb_publishable_fixture',
    createClient: (url, _key, options) => {
      assert.equal(url, 'https://zkmpjxqalntloinlaxmh.supabase.co');
      assert.equal(options.auth.persistSession, false);
      return client;
    }
  };
  const storage = await open8019StorageSession(input);
  assert.equal(bucket, 'alpha-v2-mike-evidence');
  assert.equal(await storage.get('alpha-v2/private-evidence/8019/receipt.json'), null);
  await assert.rejects(open8019StorageSession({...input, userId: request.after.version}), /authentication failed/);
  await assert.rejects(open8019StorageSession({...input, publishableKey: 'sb_secret_fixture'}), /credentials unavailable/);
});

test('8019 and 8020 isolate physical storage and publish one immutable receipt each on concurrent retry', async () => {
  const {captureAssignmentPrivateEvidence} = await import('./overnight-8019-capture-orchestration.mjs');
  const {makeAssignmentPrivateRetention} = await import('./overnight-8019-private-retention.mjs');
  const {makeAssignmentSupabaseStorage} = await import('./overnight-8019-supabase-storage.mjs');
  const objects = new Map();
  const storage = {
    async download(path) {
      return objects.has(path) ? {data: objects.get(path)} : {error: {statusCode: '404'}};
    },
    async upload(path, body, options) {
      assert.equal(options.upsert, false);
      if (objects.has(path)) return {error: {error: 'Duplicate'}};
      objects.set(path, new Blob([body]));
      return {data: {}};
    }
  };
  const run = (id, input = request) => captureAssignmentPrivateEvidence(input, {
    authorize: async scope => scope.assignmentId === id,
    capture: async ({viewport, commit, version}) => ({commit, version, privateAccessVerified: true, bytes: png(viewport)}),
    retain: makeAssignmentPrivateRetention(makeAssignmentSupabaseStorage(storage, id), id)
  }, id);
  const [first, replay, second] = await Promise.all([run('8019'), run('8019'), run('8020')]);
  assert.deepEqual(first, replay);
  assert.equal(first.receipt.assignmentId, '8019');
  assert.equal(second.receipt.assignmentId, '8020');
  assert.notEqual(first.visualEvidenceDigest, second.visualEvidenceDigest);
  assert.equal(objects.size, 8);
  assert.equal(JSON.parse(await objects.get('receipt.json').text()).assignmentId, '8019');
  assert.equal(JSON.parse(await objects.get('8020/receipt.json').text()).assignmentId, '8020');
  assert.ok([...objects.keys()].some(key => key.startsWith('images/')));
  assert.ok([...objects.keys()].some(key => key.startsWith('8020/images/')));
  await assert.rejects(run('8020', {...request, stagingRunId: 1234}), /Conflicting private evidence receipt/);
  await assert.rejects(makeAssignmentSupabaseStorage(storage, '8020').get('alpha-v2/private-evidence/8019/receipt.json'), /path denied/);
  assert.throws(() => run('8018'), /Unsupported evidence assignment/);
  assert.equal(objects.size, 8);
});

test('retention refuses to publish a receipt over conflicting bytes at an existing image key', async () => {
  const {makeAssignmentPrivateRetention} = await import('./overnight-8019-private-retention.mjs');
  const {captureAssignmentPrivateEvidence} = await import('./overnight-8019-capture-orchestration.mjs');
  let receiptWritten = false;
  const retain = makeAssignmentPrivateRetention({
    async get(key) {
      if (key.endsWith('receipt.json')) return null;
      return {arrayBuffer: async () => new Uint8Array(100).buffer};
    },
    async put(key) {
      if (key.endsWith('receipt.json')) receiptWritten = true;
      return null;
    }
  }, '8020');
  await assert.rejects(captureAssignmentPrivateEvidence(request, {
    authorize: async () => true,
    capture: async ({viewport, commit, version}) => ({commit, version, privateAccessVerified: true, bytes: png(viewport)}),
    retain
  }, '8020'), /Conflicting private evidence image/);
  assert.equal(receiptWritten, false);
});

test('private runtime denies disabled execution and mismatched 8020 workflow identity before opening storage', async () => {
  const {runRegisteredMikeEvidence} = await import('./mike-evidence-runtime.mjs');
  const manifestDigest = 'c'.repeat(64);
  const lease = request.before.version;
  const event = {instanceId: 'alpha-v2-8020-' + manifestDigest, payload: {assignmentId: '8020', manifestDigest, lease}};
  const ports = {loadAuthorizedPlan: async () => ({assignmentId: '8019', manifestDigest, lease}), createClient: assert.fail};
  await assert.rejects(runRegisteredMikeEvidence({event, ports}), /execution disabled/);
  const env = {ALPHA_V2_MIKE_EVIDENCE_ENABLED: '1'};
  await assert.rejects(runRegisteredMikeEvidence({
    env, event: {...event, instanceId: 'alpha-v2-8019-' + manifestDigest}, ports
  }), /identity differs/);
  await assert.rejects(runRegisteredMikeEvidence({env, event, ports}), /plan does not match/);
});

test('private storage diagnostic verifies both namespaces and fails closed before credential access when disabled', async () => {
  const {verifyMikeEvidenceStorage} = await import('./mike-evidence-storage-diagnostic.mjs');
  const userId = request.before.version;
  const env = {
    ALPHA_V2_MIKE_STORAGE_DIAGNOSTIC_ENABLED: '1',
    MIKE_EVIDENCE_SUPABASE_KEY: 'sb_publishable_fixture',
    MIKE_EVIDENCE_SUPABASE_USER_ID: userId
  };
  await assert.rejects(verifyMikeEvidenceStorage({
    env: {...env, ALPHA_V2_MIKE_EVIDENCE_ENABLED: '1'}, createClient: assert.fail, probeId: userId
  }), /disabled/);
  const objects = new Map();
  const createClient = () => {
    let signedIn = false;
    return {
      auth: {signInWithPassword: async () => {
        signedIn = true;
        return {data: {user: {id: userId}, session: {access_token: 'fixture'}}};
      }},
      storage: {from: () => ({
        upload: async (path, body, {upsert}) => {
          if (!signedIn || upsert || path.endsWith('/8018.json')) return {error: {statusCode: '403'}};
          if (objects.has(path)) return {error: {error: 'Duplicate'}};
          objects.set(path, body);
          return {data: {}};
        },
        download: async path => signedIn ? {data: objects.get(path)} : {error: {statusCode: '404'}}
      })}
    };
  };
  const options = {env, createClient, probeId: userId};
  const result = await verifyMikeEvidenceStorage(options);
  assert.deepEqual(result, {authenticated: true, upload: true, download: true,
    anonymousDenied: true, overwriteDenied: true, outOfScopeDenied: true});
  assert.deepEqual(await verifyMikeEvidenceStorage(options), result);
  assert.deepEqual([...objects.keys()].sort(), [
    `diagnostics/${userId}/8019.json`, `diagnostics/${userId}/8020.json`
  ]);
});

test('diagnostic transport keeps the user token scoped to the pinned project and diagnostic paths', async () => {
  const {makeDiagnosticSupabaseClient} = await import('./mike-evidence-storage-diagnostic-transport.mjs');
  const origin = 'https://zkmpjxqalntloinlaxmh.supabase.co';
  const id = request.before.version;
  const calls = [];
  const client = makeDiagnosticSupabaseClient(origin, 'sb_publishable_fixture', {}, async (url, options) => {
    calls.push({url, options});
    return url.includes('/auth/v1/') ? Response.json({user: {id}, access_token: 'fixture'})
      : new Response('{}');
  });
  await client.auth.signInWithPassword({email: 'fixture', password: 'fixture'});
  const storage = client.storage.from('alpha-v2-mike-evidence');
  const path = `diagnostics/${id}/8019.json`;
  await storage.upload(path, new Blob(['{}']), {contentType: 'application/json', upsert: false});
  await storage.download(path);
  await assert.rejects(storage.download('receipt.json'), /path denied/);
  assert.throws(() => client.storage.from('unrelated'), /bucket denied/);
  assert.throws(() => makeDiagnosticSupabaseClient('https://example.invalid', 'sb_publishable_fixture'), /project or key denied/);
  assert.equal(calls.length, 3);
  assert.equal(calls[0].options.headers.Authorization, undefined);
  assert.equal(calls[1].options.headers.Authorization, 'Bearer fixture');
  assert.equal(calls[1].options.headers['x-upsert'], 'false');
  assert.match(calls[2].url, /\/object\/authenticated\//);
  assert.ok(calls.every(call => call.url.startsWith(origin + '/') && call.options.redirect === 'error'));
});
