import test from 'node:test';
import assert from 'node:assert/strict';
import {makeDiagnosticSupabaseClient} from './mike-evidence-storage-diagnostic-transport.mjs';
const path = 'diagnostics/12345678-1234-1234-1234-123456789abc/8019.json';
const storage = response => makeDiagnosticSupabaseClient('https://zkmpjxqalntloinlaxmh.supabase.co', 'sb_publishable_fixture', {}, async () => response).storage.from('alpha-v2-mike-evidence');
test('download retains explicit policy denial on HTTP 400', async () => {
  const result = await storage(new Response(JSON.stringify({message:'new row violates row-level security policy'}), {status:400})).download(path);
  assert.equal(result.error.status,400);
  assert.match(result.error.message,/row-level security policy/);
});
test('malformed error body retains HTTP status', async () => {
  const result = await storage(new Response('invalid', {status:503})).download(path);
  assert.equal(result.error.status,503);
  assert.equal(result.error.message,undefined);
});
test('successful download preserves bytes', async () => {
  const result = await storage(new Response('fixture')).download(path);
  assert.equal(await result.data.text(),'fixture');
});

test('private download recognizes only the observed Storage 404 envelope over HTTP 400', async () => {
  const envelope = {statusCode: '404', error: 'not_found', code: 'NoSuchKey'};
  const response = payload => new Response(JSON.stringify(payload), {status: 400});
  assert.equal((await storage(response(envelope)).download(path)).error.statusCode, 404);
  assert.equal((await storage(response({...envelope, code: 'Other'})).download(path)).error.statusCode, undefined);
  assert.equal((await storage(new Response(JSON.stringify(envelope), {status: 503})).download(path)).error.statusCode, undefined);
});
