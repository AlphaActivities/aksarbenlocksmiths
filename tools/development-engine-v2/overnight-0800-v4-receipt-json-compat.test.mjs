import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root=new URL('./sql/',import.meta.url);
const original=readFileSync(new URL('overnight-0800-v4-receipt-diagnostics.review.sql',root),'utf8');
const proposed=readFileSync(new URL('overnight-0800-v4-receipt-json-compat.review.sql',root),'utf8');
const singleDecode=" -- Strict transport compatibility: unwrap one JSONB string containing a JSON object.\n -- The original exact 11-field validator below is unchanged and remains mandatory.\n IF jsonb_typeof(p_receipt)='string' THEN\n  p_receipt := (p_receipt #>> '{}')::jsonb;\n END IF;\n";
test('receipt JSON transport fix only performs one guarded normalization, no changes to exact validation or writes',()=>{
 assert.equal(proposed.replace(singleDecode,''),original);
 assert.equal((proposed.match(/\$\$;/g)||[]).length,1);
 assert.equal((proposed.match(/UPDATE engine_v2\./g)||[]).length,1);
 assert.match(proposed,/SECURITY DEFINER SET search_path TO 'pg_catalog'/);
 assert.doesNotMatch(proposed,/GRANT|REVOKE|CREATE TABLE/i);
});
test('normalize only JSONB scalar string once, preserving all original failure checks',()=>{
 assert.match(singleDecode,/jsonb_typeof\(p_receipt\)='string'/);
 assert.match(singleDecode,/#>> '\{\}'/);
 assert.match(proposed,/keyCount11/);
 assert.match(proposed,/visualEvidenceDigestShape/);
 assert.match(proposed,/V4 completion receipt rejected, checks/);
});
