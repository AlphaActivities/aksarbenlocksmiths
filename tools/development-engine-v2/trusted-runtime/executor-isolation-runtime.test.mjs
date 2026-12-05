import assert from 'node:assert/strict';
import test from 'node:test';
import { readCloudflareRuntimeTokenId } from './executor-isolation-runtime.mjs';

const id = 'a'.repeat(32);
const env = { CLOUDFLARE_API_TOKEN: 'synthetic-fixture' };

test('extracts only the identifier of the token presented by the runtime', async () => {
 const actual = await readCloudflareRuntimeTokenId(env, async (url, options) => {
  assert.equal(url, 'https://api.cloudflare.com/client/v4/user/tokens/verify');
  assert.equal(options.redirect, 'error');
  assert.equal(options.headers.Authorization, 'Bearer ' + env.CLOUDFLARE_API_TOKEN);
  return Response.json({ success: true, result: { id, status: 'active', extra: 'discard' } });
 });
 assert.equal(actual, id);
});

test('rejects unavailable, inactive, or malformed token evidence without leaking response data', async () => {
 await assert.rejects(readCloudflareRuntimeTokenId(env, async () =>
  new Response(env.CLOUDFLARE_API_TOKEN, { status: 403 })), /^Error: Cloudflare runtime token verification HTTP 403$/);
 for (const result of [{ id, status: 'expired' }, { id: 'invalid', status: 'active' }]) {
  await assert.rejects(readCloudflareRuntimeTokenId(env, async () =>
   Response.json({ success: true, result })), /identity could not be verified/);
 }
 await assert.rejects(readCloudflareRuntimeTokenId(env, async () =>
  new Response(env.CLOUDFLARE_API_TOKEN)), /^Error: Invalid Cloudflare runtime token evidence$/);
});
