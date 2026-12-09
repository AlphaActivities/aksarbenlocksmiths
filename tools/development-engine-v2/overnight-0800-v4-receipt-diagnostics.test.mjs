import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const dir=new URL('./sql/',import.meta.url);
const original=readFileSync(new URL('overnight-0800-v4-execution.review.sql',dir),'utf8').match(/CREATE FUNCTION engine_v2\.overnight_0800_v4_finish\([\s\S]*?\n\$\$;/)?.[0];
const diagnostic=readFileSync(new URL('overnight-0800-v4-receipt-diagnostics.review.sql',dir),'utf8');
const start=diagnostic.indexOf('CREATE OR REPLACE FUNCTION engine_v2.overnight_0800_v4_finish(');
const replacement=diagnostic.slice(start).replace('CREATE OR REPLACE FUNCTION','CREATE FUNCTION').replace(/THEN RAISE EXCEPTION 'V4 completion receipt rejected, checks: %',[\s\S]*?END IF;/,"THEN RAISE EXCEPTION 'V4 completion receipt rejected'; END IF;");
test('diagnostic deployment changes only the rejection error description, no guard predicates',()=>{
 assert.ok(original);
 assert.equal(replacement.trim(),original.trim());
 assert.match(diagnostic,/SECURITY DEFINER SET search_path TO 'pg_catalog'/);
 assert.doesNotMatch(diagnostic,/GRANT|REVOKE|CREATE TABLE/i);
});
test('diagnostic reports no field values, just Boolean checks',()=>{
 assert.match(diagnostic,/jsonb_build_object/);
 assert.match(diagnostic,/keyCount11/);
 assert.match(diagnostic,/visualEvidenceDigestShape/);
 assert.doesNotMatch(diagnostic,/p_receipt::text|p_receipt::varchar/);
});

test('SQL diagnostic has exactly one function body and one guarded state update',()=>{
 assert.equal((diagnostic.match(/\$\$;/g)||[]).length,1);
 assert.equal((diagnostic.match(/UPDATE engine_v2\./g)||[]).length,1);
 assert.equal((diagnostic.match(/THEN RAISE EXCEPTION 'V4 completion receipt rejected, checks: %'/g)||[]).length,1);
 assert.match(diagnostic,/\{40\}\$'/);
 assert.match(diagnostic,/\{64\}\$'/);
});
