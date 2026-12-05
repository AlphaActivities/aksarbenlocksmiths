import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveBrowserCandidate} from './browser-registered-candidate.mjs';
test('candidate fails closed without trusted verification key',async()=>{
 await assert.rejects(resolveBrowserCandidate({batchId:'999999'},process.cwd()),/Independent approval key not configured/);
});
test('malformed candidate cannot pass even with a supplied approval',async()=>{
 const manifest=JSON.parse(await (await import('node:fs/promises')).readFile(new URL('./requests/batch-905-approval.json',import.meta.url),'utf8'));
 await assert.rejects(resolveBrowserCandidate({batchId:'905',position:1},process.cwd(),async()=>({manifest,commit:'a'.repeat(40)})),/Invalid dynamic test envelope/);
});
