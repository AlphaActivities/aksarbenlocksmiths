import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const sql=readFileSync(new URL('./8018-verified-inbox.review.sql',import.meta.url),'utf8');
test('owner completion notice only follows an actual independently verified strict 8018 receipt',()=>{
 assert.match(sql,/NEW\.revision=2/);
 assert.match(sql,/NEW\.receipt->'verified'='true'::jsonb/);
 assert.match(sql,/NEW\.receipt->>'assignmentId'='8018'/);
 assert.match(sql,/OLD\.receipt IS DISTINCT FROM NEW\.receipt/);
 assert.match(sql,/visualEvidenceDigest/);
 assert.match(sql,/CROSS JOIN engine_v2\.overnight_0800_v4_execution/);
});
test('owner inbox notification cannot duplicate, disclose customer data or send unconsented push',()=>{
 assert.match(sql,/ON CONFLICT\(owner_id,event_key\) DO NOTHING/g);
 assert.match(sql,/command_center_owners owner/);
 assert.match(sql,/command_center_notifications/);
 assert.doesNotMatch(sql,/webpush|http_post|sendNotification|CUSTOMER|service_role|p256dh|auth_key/i);
 assert.match(sql,/REVOKE ALL ON FUNCTION/);
 assert.doesNotMatch(sql,/DROP\s+(?:TABLE|FUNCTION|TRIGGER)/i);
});
test('notification trigger uses constrained schema names and no exposed RPC',()=>{
 assert.match(sql,/LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog'/);
 assert.match(sql,/AFTER UPDATE OF receipt ON engine_v2\.overnight_0800_v4_execution/);
 assert.match(sql,/FOR EACH ROW EXECUTE FUNCTION engine_v2\.command_center_v4_receipt_notice/);
 assert.doesNotMatch(sql,/GRANT EXECUTE|CREATE OR REPLACE FUNCTION public\./i);
});
