-- DISPOSABLE PostgreSQL only, actual synthetic PNG bytes, not Supabase API.
BEGIN;
DO $$ BEGIN
 IF current_setting('mike.github_browser_intake_fixture',true) IS DISTINCT FROM 'yes'
 OR current_database()<>'postgres' OR session_user<>'postgres'
 OR current_setting('server_version_num')::int/10000<>17
 OR to_regnamespace('engine_v2_mike_github_claim_fixture') IS NULL
 OR to_regrole('mike_real_ledger_observer_fixture') IS NULL
 OR EXISTS(SELECT 1 FROM storage.objects)
 OR EXISTS(SELECT 1 FROM engine_v2_mike_pilot_review.debit)
 THEN RAISE EXCEPTION 'disposable browser intake required'; END IF;
END $$;
CREATE ROLE mike_browser_writer_fixture LOGIN INHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOREPLICATION PASSWORD 'disposable-browser-writer-only' IN ROLE authenticated;
CREATE ROLE mike_browser_reader_fixture LOGIN INHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOREPLICATION PASSWORD 'disposable-browser-reader-only' IN ROLE authenticated;
ALTER ROLE mike_browser_reader_fixture SET default_transaction_read_only=on;
-- Unlike the separate metadata test, the session login determines identity.
-- No caller-controlled fixture.request_uid can impersonate a storage principal.
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT CASE session_user WHEN 'mike_browser_writer_fixture' THEN '11111111-1111-1111-1111-111111111111'::uuid
 WHEN 'mike_browser_reader_fixture' THEN '22222222-2222-2222-2222-222222222222'::uuid ELSE NULL END
$$;
ALTER TABLE storage.objects ADD COLUMN payload bytea NOT NULL CHECK(octet_length(payload) BETWEEN 57 AND 700000);
SET LOCAL ROLE mike_pilot_owner_review;
CREATE FUNCTION engine_v2_mike_github_claim_fixture.observe_permit(g text,m text,s integer,o text,r text,n text,run text,check_run text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT session_user='mike_real_ledger_observer_fixture' AND current_setting('transaction_read_only')='on' AND EXISTS(
 SELECT 1 FROM engine_v2_mike_github_claim_fixture.slot_plan p
 JOIN engine_v2_mike_github_claim_fixture.storage_scope ss USING(slot)
 JOIN engine_v2_mike_pilot_review.pilot l ON l.singleton
 WHERE p.slot=s AND p.grant_digest=g AND p.manifest_digest=m AND p.operation_digest=o
 AND p.release_digest=r AND p.run_nonce=n AND p.run_id=run AND p.check_run_id=check_run
 AND l.grant_digest=g AND l.manifest_digest=m AND l.enabled AND NOT l.retired
 AND NOT p.revoked AND NOT ss.revoked AND p.valid_until>statement_timestamp()
 AND ss.expires_at>statement_timestamp() AND l.expires_at>statement_timestamp())
$$;
REVOKE ALL ON FUNCTION engine_v2_mike_github_claim_fixture.observe_permit(text,text,integer,text,text,text,text,text) FROM PUBLIC;
GRANT USAGE ON SCHEMA engine_v2_mike_github_claim_fixture TO mike_real_ledger_observer_fixture;
GRANT EXECUTE ON FUNCTION engine_v2_mike_github_claim_fixture.observe_permit(text,text,integer,text,text,text,text,text) TO mike_real_ledger_observer_fixture;
RESET ROLE;
COMMIT;
