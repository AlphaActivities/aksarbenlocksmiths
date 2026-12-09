import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=(name)=>readFileSync(new URL('./'+name,import.meta.url),'utf8');
const app=read('app.mjs'),notifications=read('notifications.mjs'),sql=read('universal-audit-and-notice.review.sql'),details=read('8018-details-projection.review.sql'),css=read('styles.css');
test('each of four clients resolves its own GitHub evidence repository',()=>{
 for(const repo of ['aksarbenlocksmiths','Missy-dours-homes','Rodents-Extermination','Pulse-of-divinity'])assert(app.includes(repo));
 assert.match(app,/reportRepos\[client\]/);
 assert.match(app,/\^\[a-f0-9\]\{40\}\$/);
 assert.match(app,/Number\.isSafeInteger/);
 assert.match(app,/rel="noopener noreferrer"/);
});
test('owner reports expose readable objective and real evidence but never invent duration',()=>{
 assert.match(details,/2000/);
 assert.match(details,/'browserRunId'/);
 assert.match(details,/'stagingVersion'/);
 assert.match(details,/'visualEvidenceDigest'/);
 assert.match(details,/command_center_task_audit/);
 assert.match(app,/Duration: Not recorded/);
 assert.match(app,/Completed: /);
 assert.match(app,/Copy engineering report/);
 assert.match(app,/navigator\.clipboard\.writeText/);
});
test('inbox expands linked reports, constrains client and category, and stays screenshot friendly',()=>{
 assert.match(app,/function notificationReport/);
 assert.match(app,/<details><summary>View engineering report/);
 assert.match(app,/escapeHtml\(value\)/);
 assert.match(app,/data-category/);
 assert.match(notifications,/\['verified','blocked','running','recovered','approval','update'\]/);
 assert.match(notifications,/\^\[0-9\]\{3,6\}\$/);
 assert.match(css,/overflow-wrap:anywhere/);
});
test('private audit is append-only and captures future actual state changes only',()=>{
 assert.match(sql,/CREATE TABLE IF NOT EXISTS engine_v2\.command_center_task_audit/);
 assert.match(sql,/AFTER INSERT OR UPDATE OF status,evidence ON engine_v2\.dynamic_tasks/);
 assert.match(sql,/RETURNING id INTO event_id/);
 assert.match(sql,/NEW\.status IS NOT DISTINCT FROM OLD\.status/);
 assert.match(sql,/REVOKE ALL ON TABLE engine_v2\.command_center_task_audit FROM PUBLIC,anon,authenticated/);
 assert.match(sql,/SECURITY DEFINER SET search_path TO 'pg_catalog'/);
 assert.doesNotMatch(sql,/sendNotification|http_post|production_allowed\s*=\s*true|UPDATE engine_v2\.dynamic_tasks/i);
});
test('historical timestamps come only from verified GitHub workflows, not fabricated assignment dates',()=>{
 const source=read('historical-github-verification.review.sql');
 assert.match(source,/CREATE TABLE IF NOT EXISTS engine_v2\.command_center_historical_workflows/);
 assert.match(source,/workflow_reported_at/);
 assert.match(source,/ON CONFLICT\(batch_id,task_position,github_run_id\) DO NOTHING/);
 assert.equal((source.match(/'2026-[0-9]{2}-[0-9]{2}T/g)||[]).length,34);
 assert.match(details,/command_center_historical_workflows/);
 assert(details.includes("d.batch_id ~ '^[0-9]{3}$'"));
 assert(details.includes("d.batch_id <> '001'"));
 assert(sql.includes("assignment_label:=case when NEW.batch_id"));
 assert.match(app,/GitHub verification updated/);
 assert.match(app,/not full assignment duration/);
 assert.equal((details.match(/\$function\$/g)||[]).length,2);
});
test('notification RPC checks owner identity and uses bounded owner inbox only',()=>{
 assert.match(sql,/CREATE OR REPLACE FUNCTION public\.alpha_v2_command_center_list_notifications/);
 assert.match(sql,/auth\.uid\(\)/);
 assert.match(sql,/command_center_owners/);
 assert.match(sql,/where owner_id=\(select auth\.uid\(\)\)/);
 assert.match(sql,/limit 100/);
 assert.match(sql,/ON CONFLICT\(owner_id,event_key\) DO NOTHING/);
});
