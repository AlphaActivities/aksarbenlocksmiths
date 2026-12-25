-- READ ONLY, Mike 8019, exact observed PRE catalog plus the three pinned policy predicates.
-- A false readiness result is a STOP condition, not an instruction to fix/alter anything.
WITH existing_policies(table_name,policy_name,cmd,qual,check_expr,roles,permissive) AS (VALUES
 ('objects', 'alpha_v2_mike_evidence_create', 'INSERT', NULL::text, '((bucket_id = ''alpha-v2-mike-evidence''::text) AND ( SELECT engine_v2.is_mike_evidence_storage_identity() AS is_mike_evidence_storage_identity) AND ((name = ANY (ARRAY[''receipt.json''::text, ''8020/receipt.json''::text])) OR (name ~ ''^(8020/)?(images/[a-f0-9]{64}|before/[a-f0-9]{40}/[a-f0-9-]{36}/(390|820|1440))[.]png$''::text)))', '{authenticated}', 'PERMISSIVE'),
 ('objects', 'alpha_v2_mike_evidence_diagnostic_create', 'INSERT', NULL::text, '((bucket_id = ''alpha-v2-mike-evidence''::text) AND ( SELECT engine_v2.is_mike_evidence_storage_identity() AS is_mike_evidence_storage_identity) AND (name ~ ''^diagnostics/[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}/(8019|8020)[.]json$''::text))', '{authenticated}', 'PERMISSIVE'),
 ('objects', 'alpha_v2_mike_evidence_diagnostic_read', 'SELECT', '((bucket_id = ''alpha-v2-mike-evidence''::text) AND ( SELECT engine_v2.is_mike_evidence_storage_identity() AS is_mike_evidence_storage_identity) AND (name ~ ''^diagnostics/[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}/(8019|8020)[.]json$''::text))', NULL::text, '{authenticated}', 'PERMISSIVE'),
 ('objects', 'alpha_v2_mike_evidence_read', 'SELECT', '((bucket_id = ''alpha-v2-mike-evidence''::text) AND ( SELECT engine_v2.is_mike_evidence_storage_identity() AS is_mike_evidence_storage_identity) AND ((name = ANY (ARRAY[''receipt.json''::text, ''8020/receipt.json''::text])) OR (name ~ ''^(8020/)?(images/[a-f0-9]{64}|before/[a-f0-9]{40}/[a-f0-9-]{36}/(390|820|1440))[.]png$''::text)))', NULL::text, '{authenticated}', 'PERMISSIVE')
), new_policies(table_name,policy_name,cmd,qual,check_expr,roles,permissive) AS (VALUES
 ('objects', 'alpha_v2_mike_fresh_baseline_read', 'SELECT', '((bucket_id = ''alpha-v2-mike-evidence''::text) AND ( SELECT engine_v2.is_mike_evidence_storage_identity() AS is_mike_evidence_storage_identity) AND (name = ANY (ARRAY[''fresh-baseline-review/8019/82c04237483c2e89478310e3517e2cfc4ab3d7c7e4bf38b46b5d1c802251c43c/390.png''::text, ''fresh-baseline-review/8019/82c04237483c2e89478310e3517e2cfc4ab3d7c7e4bf38b46b5d1c802251c43c/820.png''::text, ''fresh-baseline-review/8019/82c04237483c2e89478310e3517e2cfc4ab3d7c7e4bf38b46b5d1c802251c43c/1440.png''::text])))', NULL::text, '{authenticated}', 'PERMISSIVE'),
 ('objects', 'alpha_v2_mike_fresh_baseline_create', 'INSERT', NULL::text, '((bucket_id = ''alpha-v2-mike-evidence''::text) AND ( SELECT engine_v2.is_mike_evidence_storage_identity() AS is_mike_evidence_storage_identity) AND (name = ANY (ARRAY[''fresh-baseline-review/8019/82c04237483c2e89478310e3517e2cfc4ab3d7c7e4bf38b46b5d1c802251c43c/390.png''::text, ''fresh-baseline-review/8019/82c04237483c2e89478310e3517e2cfc4ab3d7c7e4bf38b46b5d1c802251c43c/820.png''::text, ''fresh-baseline-review/8019/82c04237483c2e89478310e3517e2cfc4ab3d7c7e4bf38b46b5d1c802251c43c/1440.png''::text])))', '{authenticated}', 'PERMISSIVE'),
 ('buckets', 'alpha_v2_mike_private_bucket_read', 'SELECT', '((id = ''alpha-v2-mike-evidence''::text) AND (public IS FALSE) AND ( SELECT engine_v2.is_mike_evidence_storage_identity() AS is_mike_evidence_storage_identity))', NULL::text, '{authenticated}', 'PERMISSIVE')
), expected_post AS (SELECT * FROM existing_policies UNION ALL SELECT * FROM new_policies),
actual AS (
 SELECT tablename::text,policyname::text,cmd::text,qual::text,with_check::text,roles::text,permissive::text
 FROM pg_policies WHERE schemaname='storage' AND tablename IN ('objects','buckets')
), matches AS (
 SELECT NOT EXISTS((SELECT * FROM actual EXCEPT SELECT * FROM existing_policies) UNION ALL (SELECT * FROM existing_policies EXCEPT SELECT * FROM actual)) AS pre,
        NOT EXISTS((SELECT * FROM actual EXCEPT SELECT * FROM expected_post) UNION ALL (SELECT * FROM expected_post EXCEPT SELECT * FROM actual)) AS post
), state AS (
 SELECT
  (SELECT count(*)=1 AND bool_and(public IS FALSE AND file_size_limit=15000064 AND allowed_mime_types=ARRAY['image/png','application/octet-stream','application/json']::text[]) FROM storage.buckets WHERE id='alpha-v2-mike-evidence') AS private_bucket,
  (SELECT count(*)=2 AND bool_and(c.relrowsecurity) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='storage' AND c.relname IN ('objects','buckets')) AS rls,
  (SELECT count(*)=2 AND bool_and(NOT rolsuper AND NOT rolbypassrls) FROM pg_roles WHERE rolname IN ('anon','authenticated')) AND NOT pg_has_role('anon','authenticated','MEMBER') AS role_boundary,
  (SELECT bool_and(has_table_privilege(r,'storage.'||t,op)) FROM unnest(ARRAY['anon','authenticated']) r CROSS JOIN unnest(ARRAY['objects','buckets']) t CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE']) op) AS same_table_privileges,
  (SELECT count(*)=1 AND bool_and(p.pronargs=0 AND p.prorettype='boolean'::regtype AND p.prosecdef AND p.provolatile='s' AND p.proconfig=ARRAY['search_path=pg_catalog']::text[] AND
     trim(regexp_replace(p.prosrc,'[[:space:]]+',' ','g'))='select exists ( select 1 from engine_v2.mike_evidence_storage_identities where user_id = (select auth.uid()) )' AND
     has_function_privilege('authenticated',p.oid,'EXECUTE') AND NOT has_function_privilege('anon',p.oid,'EXECUTE') AND
     NOT EXISTS(SELECT 1 FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE a.grantee=0 AND a.privilege_type='EXECUTE'))
     FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='engine_v2' AND p.proname='is_mike_evidence_storage_identity') AS identity_helper,
  (SELECT count(*)=1 FROM engine_v2.mike_evidence_storage_identities) AND (SELECT count(*)=1 FROM engine_v2.mike_evidence_storage_identities i JOIN auth.users u ON u.id=i.user_id) AS dedicated_identity,
  (SELECT count(*)=6 AND count(*) FILTER (WHERE name LIKE 'before/%')=1 AND count(*) FILTER (WHERE name LIKE 'fresh-baseline-review/8019/%')=0 AND count(*) FILTER (WHERE name='receipt.json')=0 FROM storage.objects WHERE bucket_id='alpha-v2-mike-evidence') AS evidence_unchanged,
  (SELECT count(*)=1 FROM engine_v2.command_center_8019_execution WHERE assignment_id='8019') AND (SELECT count(*)=0 FROM engine_v2.command_center_8019_completion WHERE assignment_id='8019') AS registry_unchanged
), guards AS (
 SELECT coalesce(private_bucket AND rls AND role_boundary AND same_table_privileges AND identity_helper AND dedicated_identity AND evidence_unchanged AND registry_unchanged,false) AS ok FROM state
)
SELECT jsonb_build_object('kind','mike-8019-storage-catalog-readiness','preMigrationReady',guards.ok AND matches.pre,'postMigrationReady',guards.ok AND matches.post,'existingPolicyMatch',matches.pre,'postPolicyMatch',matches.post,'allOtherGuards',guards.ok,'checks',to_jsonb(state),'actualPolicyCount',(SELECT count(*) FROM actual)) AS readiness
FROM state CROSS JOIN guards CROSS JOIN matches;
