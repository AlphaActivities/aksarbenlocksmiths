// CI lint for the already deployed dormant SQL contract.
// These are source invariants; live role and negative-claim probes are separate.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const checkpoint=readFileSync(new URL('./sql/overnight-checkpoint-dormant.sql',import.meta.url),'utf8');
const claims=readFileSync(new URL('./sql/overnight-claims-dormant.sql',import.meta.url),'utf8');
test('dormant checkpoint cannot be enabled by normal UPDATE',()=>{
 assert.match(checkpoint,/enabled boolean not null default false check\(enabled=false\)/);
 assert.match(checkpoint,/enable row level security/);
 assert.match(checkpoint,/revoke all on engine_v2\.overnight_checkpoints/);
 assert.match(checkpoint,/approval_commit=c\.approval_commit/);
 assert.match(checkpoint,/c\.enabled=true/);
 assert(!/grant\s+(insert|update|delete)\s+on\s+engine_v2\.overnight_checkpoints/i.test(checkpoint));
});
test('claims permit no parallel running tasks or direct protected table writes',()=>{
 assert.match(claims,/overnight_single_running_task/);
 assert.match(claims,/status='running'/);
 assert.match(claims,/for update/);
 assert.match(claims,/c\.enabled is distinct from true/);
 assert.match(claims,/c\.revision<>p_revision/);
 assert.match(claims,/prev\.status<>'verified'/);
 assert.match(claims,/q\.attempts\+1/);
 assert.match(claims,/revoke all on engine_v2\.overnight_tasks/);
 assert(!/grant\s+(insert|update|delete)\s+on\s+engine_v2\.overnight_tasks/i.test(claims));
});
test('public clients receive no overnight execution or read permissions',()=>{
 for(const s of [checkpoint,claims]){
  assert.match(s,/from public,anon,authenticated,service_role/);
  assert(!/grant execute .* to (?:anon|authenticated|service_role)/i.test(s));
 }
 assert.match(claims,/grant execute on function engine_v2\.overnight_claim_expected/);
 assert.match(claims,/to alpha_v2_runner/);
});

test('exact 0800 SQL audit is read only and preserves the signed provisioning gate',()=>{
 const audit=readFileSync(new URL('./sql/overnight-0800-activation-audit.sql',import.meta.url),'utf8');
 const code=audit.replace(/^--[^\n]*$/gm,'');
 assert.match(code,/WITH evidence AS/);
 assert.match(code,/batch_id='0800'/);
 assert.match(code,/assignment_id='8018'/);
 assert.match(code,/manifest->>'client'='mike'/);
 assert.match(code,/has_table_privilege\('alpha_v2_runner'/);
 assert.match(code,/has_function_privilege\('alpha_v2_runner'/);
 assert.match(code,/BLOCKED_UNSIGNED_OR_UNREGISTERED/);
 assert.match(code,/BLOCKED_PROTECTED_ACTIVATION/);
 assert.match(code,/DB_ONLY_READY_INDEPENDENT_SIGNER_AND_CLOUDFLARE_REQUIRED/);
 assert(!/^\s*(?:INSERT|UPDATE|DELETE|ALTER|DROP|TRUNCATE|CREATE|REVOKE|GRANT|CALL|DO)\b/im.test(code));
});

test('signed 8018 registration SQL is atomic and preserves dormant database lock',()=>{
 const sql=readFileSync(new URL('./sql/overnight-0800-disabled-registration.review.sql',import.meta.url),'utf8');
 for(const term of [
  '940b7695ffa0d1ce3bc83b451035c8a34292b92d38e8889683dbee7309c705d7',
  'bd0a41001e20133e9f1274b17ccbc6848ab29873',
  '61a05e351c739933f35bf91bd21533b20cedf89f',
  "a.manifest->>'batchId'='0800'",
  "a.manifest->'tasks'->0->>'assignmentId'='8018'",
  "pg_get_constraintdef(oid)='CHECK ((enabled = false))'",
  'NOT has_table_privilege',
  'false AS activation_enabled',
  "SELECT c.batch_id,1,'8018'",
  'WITH input AS',
  'RETURNING batch_id',
 ])assert(sql.includes(term),term);
 assert(!/\bALTER\s+TABLE\b|\bDROP\s+CONSTRAINT\b|\bCREATE\s+ROLE\b|\bGRANT\s+ALL\b/i.test(sql));
 assert(!/\benabled\s*=\s*true\b/i.test(sql));
 assert(!/\bUPDATE\s+engine_v2\b|\bDELETE\s+FROM\s+engine_v2\b/i.test(sql));
 assert.equal((sql.match(/\bINSERT INTO engine_v2\./g)||[]).length,4);
});

test('future activation migration is a single signed batch gate and never enables rows',()=>{
 const sql=readFileSync(new URL('./sql/overnight-0800-scoped-activation-gate.review.sql',import.meta.url),'utf8');
 assert.match(sql,/DO \$guard\$/);
 assert.match(sql,/Previous immutable activation lock is missing or changed/);
 assert.match(sql,/require new owner approval/);
 assert.match(sql,/Exact signed and still dormant registration is unavailable/);
 assert.match(sql,/RESTRICTED RUNNER ROLE HAS UNSAFE DIRECT WRITE PRIVILEGES/i);
 for(const value of [
  '940b7695ffa0d1ce3bc83b451035c8a34292b92d38e8889683dbee7309c705d7',
  'bd0a41001e20133e9f1274b17ccbc6848ab29873',
  "batch_id='0800'",
  "enabled=false OR (",
  "checkpoint->>'enabled'='true'",
  "checkpoint->>'productionAllowed'='false'",
  "checkpoint->>'maxSpendCents'='0'",
  "checkpoint->'tasks'->0->>'assignmentId'='8018'",
  'NOT VALID;',
  'VALIDATE CONSTRAINT overnight_checkpoints_enabled_check;',
 ])assert(sql.includes(value),value);
 assert(!/\bUPDATE\s+engine_v2\.overnight_checkpoints\b/i.test(sql));
 assert(!/\bINSERT\s+INTO\s+engine_v2\b/i.test(sql));
 assert(!/\bGRANT\b/i.test(sql.replace(/^--[^\n]*$/gm,'')));
});

test('owner Command Center overnight status RPC is read only and owner gated',()=>{
 const sql=readFileSync(new URL('./sql/overnight-owner-status-rpc.review.sql',import.meta.url),'utf8');
 const body=sql.replace(/^--[^\n]*$/gm,'');
 for(const value of [
  'public.alpha_v2_overnight_owner_status()',
  'SECURITY DEFINER',
  "SET search_path TO ''",
  "auth.uid()",
  "engine_v2.command_center_owners",
  "engine_v2.overnight_status_summary('0800')",
  "'productionAllowed',false",
  "'additionalSpendCents',0",
  "REVOKE ALL ON FUNCTION public.alpha_v2_overnight_owner_status() FROM PUBLIC, anon",
  "GRANT EXECUTE ON FUNCTION public.alpha_v2_overnight_owner_status() TO authenticated",
 ])assert(body.includes(value),value);
 assert(!/\b(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM|ALTER\s+TABLE|DROP\s+TABLE|CREATE\s+TABLE)\b/i.test(body));
 assert(!/\b(?:lease|receipt|access_token|secret|private_key)\b/i.test(body));
 assert(!/\b(?:GRANT\s+ALL|TO\s+anon|TO\s+PUBLIC)\b/i.test(body));
});

test('pending review 0800 registration reader exposes exact signed scope to runner only',()=>{
 const sql=readFileSync(new URL('./sql/overnight-0800-registration-reader.review.sql',import.meta.url),'utf8');
 for(const expected of [
  'CREATE OR REPLACE FUNCTION engine_v2.overnight_read_registration(p_batch text)',
  'STABLE SECURITY DEFINER',
  "SET search_path TO 'pg_catalog'",
  'engine_v2.overnight_checkpoints',
  'engine_v2.approval_registry',
  'engine_v2.dynamic_batches',
  'engine_v2.overnight_tasks',
  "p_batch='0800'",
  "'bd0a41001e20133e9f1274b17ccbc6848ab29873'",
  "'940b7695ffa0d1ce3bc83b451035c8a34292b92d38e8889683dbee7309c705d7'",
  "'61a05e351c739933f35bf91bd21533b20cedf89f'",
  "'src/admin/admin.css'",
  'REVOKE ALL ON FUNCTION',
  'FROM PUBLIC, anon, authenticated',
  'TO alpha_v2_runner'
 ])assert(sql.includes(expected),expected);
 assert(!/\\b(?:DROP TABLE|ALTER TABLE|UPDATE engine_v2|DELETE FROM engine_v2|INSERT INTO engine_v2)\\b/i.test(sql));
});
