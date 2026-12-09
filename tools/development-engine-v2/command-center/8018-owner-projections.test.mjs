import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const src=readFileSync(new URL('./app.mjs',import.meta.url),'utf8');
const status=readFileSync(new URL('./8018-status-projection.review.sql',import.meta.url),'utf8');
const details=readFileSync(new URL('./8018-details-projection.review.sql',import.meta.url),'utf8');
test('owner status uses authoritative v4 receipt instead of stale internal 0800 queue',()=>{
 assert.match(status,/engine_v2\.overnight_0800_v4_execution/);
 assert.match(status,/v\.batch_id <> '0800'/);
 assert.match(status,/receipt->'verified'='true'::jsonb/);
 assert.match(status,/auth\.uid\(\)/);
 assert.match(status,/SECURITY DEFINER/);
 assert.doesNotMatch(status,/\bGRANT\b|\bREVOKE\b|\bUPDATE\b|\bDELETE\b|INSERT INTO/i);
});
test('owner-only details expose allowlisted receipt identifiers but no raw JSON evidence',()=>{
 assert.match(details,/engine_v2\.overnight_0800_v4_execution/);
 assert.match(details,/'position',8018/);
 assert.match(details,/'evidence',case when v\.revision=2/);
 assert.doesNotMatch(details,/'evidence',v\.receipt\b/);
 assert.match(details,/auth\.uid\(\)/);
 assert.doesNotMatch(details,/\bGRANT\b|\bREVOKE\b|\bUPDATE\b|\bDELETE\b|INSERT INTO/i);
});
test('private UI labels 8018 as an assignment and validates evidence links before rendering',()=>{
 assert.match(src,/batch\.id==='0800'\?'Assignment 8018'/);
 assert.match(src,/function taskEvidence\(task\)/);
 assert.match(src,/Number\.isSafeInteger\(e\.stagingRunId\)/);
 assert.match(src,/escapeHtml\(digest\.slice\(0,16\)\)/);
 assert.match(src,/rel="noopener noreferrer"/);
});
