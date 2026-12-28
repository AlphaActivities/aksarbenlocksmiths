-- DISPOSABLE PostgreSQL 17 only. No live migration or activation authority.
BEGIN;
DO $$ BEGIN
 IF current_setting('mike.github_claim_disposable_fixture',true) IS DISTINCT FROM 'yes'
 OR session_user <> 'postgres' OR current_user <> 'postgres'
 OR current_database() <> 'postgres' OR current_setting('server_version_num')::int/10000 <> 17
 OR to_regnamespace('engine_v2_mike_pilot_review') IS NULL
 OR to_regnamespace('engine_v2_mike_github_claim_fixture') IS NOT NULL
 OR to_regrole('mike_github_intake_fixture') IS NOT NULL
 THEN RAISE EXCEPTION 'disposable github claim fixture required'; END IF;
END $$;
CREATE ROLE mike_github_intake_fixture LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOREPLICATION PASSWORD 'disposable-github-intake-only';
CREATE SCHEMA engine_v2_mike_github_claim_fixture AUTHORIZATION mike_pilot_owner_review;
REVOKE ALL ON SCHEMA engine_v2_mike_github_claim_fixture FROM PUBLIC;
SET LOCAL ROLE mike_pilot_owner_review;
CREATE TABLE engine_v2_mike_github_claim_fixture.slot_plan(
 slot integer PRIMARY KEY CHECK(slot BETWEEN 1 AND 6),
 grant_digest text NOT NULL CHECK(grant_digest ~ '^[a-f0-9]{64}$'),
 manifest_digest text NOT NULL CHECK(manifest_digest ~ '^[a-f0-9]{64}$'),
 operation_digest text NOT NULL UNIQUE CHECK(operation_digest ~ '^[a-f0-9]{64}$'),
 release_digest text NOT NULL CHECK(release_digest ~ '^[a-f0-9]{64}$'),
 run_nonce text NOT NULL CHECK(run_nonce ~ '^[a-f0-9]{64}$'),
 run_id text NOT NULL CHECK(run_id ~ '^[0-9]{1,30}$'),
 check_run_id text NOT NULL CHECK(check_run_id ~ '^[0-9]{1,30}$'),
 valid_until timestamptz NOT NULL,
 revoked boolean NOT NULL DEFAULT false
);
CREATE TABLE engine_v2_mike_github_claim_fixture.claim(
 slot integer PRIMARY KEY REFERENCES engine_v2_mike_github_claim_fixture.slot_plan(slot),
 jti_digest text NOT NULL UNIQUE CHECK(jti_digest ~ '^[a-f0-9]{64}$'),
 grant_digest text NOT NULL, manifest_digest text NOT NULL, operation_digest text NOT NULL UNIQUE,
 release_digest text NOT NULL, run_nonce text NOT NULL, run_id text NOT NULL, check_run_id text NOT NULL,
 claimed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE engine_v2_mike_github_claim_fixture.slot_plan ENABLE ROW LEVEL SECURITY;
ALTER TABLE engine_v2_mike_github_claim_fixture.slot_plan FORCE ROW LEVEL SECURITY;
ALTER TABLE engine_v2_mike_github_claim_fixture.claim ENABLE ROW LEVEL SECURITY;
ALTER TABLE engine_v2_mike_github_claim_fixture.claim FORCE ROW LEVEL SECURITY;
CREATE POLICY owner_only ON engine_v2_mike_github_claim_fixture.slot_plan TO mike_pilot_owner_review USING(true) WITH CHECK(true);
CREATE POLICY owner_only ON engine_v2_mike_github_claim_fixture.claim TO mike_pilot_owner_review USING(true) WITH CHECK(true);
-- Atomic JTI and original slot uniqueness plus existing seven-resource debit.
-- The protected caller must verify OIDC, grant and revocation before calling.
-- A false result is not evidence; ambiguous commit must be held, never replayed.
CREATE FUNCTION engine_v2_mike_github_claim_fixture.claim_and_debit(
 s integer,g text,m text,o text,r text,n text,run text,check_run text,j text
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v engine_v2_mike_github_claim_fixture.slot_plan%ROWTYPE;
BEGIN
 IF session_user <> 'mike_github_intake_fixture' OR j IS NULL OR j !~ '^[a-f0-9]{64}$' THEN RETURN false; END IF;
 SELECT * INTO v FROM engine_v2_mike_github_claim_fixture.slot_plan WHERE slot=s FOR UPDATE;
 IF NOT FOUND OR v.revoked OR v.valid_until<=clock_timestamp()
 OR v.grant_digest IS DISTINCT FROM g OR v.manifest_digest IS DISTINCT FROM m
 OR v.operation_digest IS DISTINCT FROM o OR v.release_digest IS DISTINCT FROM r
 OR v.run_nonce IS DISTINCT FROM n OR v.run_id IS DISTINCT FROM run OR v.check_run_id IS DISTINCT FROM check_run
 OR NOT EXISTS(SELECT 1 FROM engine_v2_mike_pilot_review.operation p WHERE p.slot=s AND p.operation_digest=o
 AND p.budget[1]>0 AND p.budget[2]>0 AND p.budget[3]>=2 AND p.budget[4]>0 AND p.budget[5]=0 AND p.budget[6]>0 AND p.budget[7]>0)
 THEN RETURN false; END IF;
 -- The subtransaction rolls back the new claim if the existing ledger rejects
 -- it. If the commit acknowledgement is lost, uniqueness persists on reconnect.
 BEGIN
  INSERT INTO engine_v2_mike_github_claim_fixture.claim(slot,jti_digest,grant_digest,manifest_digest,operation_digest,release_digest,run_nonce,run_id,check_run_id)
  VALUES(s,j,g,m,o,r,n,run,check_run) ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RETURN false; END IF;
  IF engine_v2_mike_pilot_review.debit_once(g,m,s,o) IS DISTINCT FROM true THEN
   RAISE EXCEPTION USING ERRCODE='P8019',MESSAGE='fixture debit rejected';
  END IF;
 EXCEPTION WHEN SQLSTATE 'P8019' THEN RETURN false;
 END;
 RETURN true;
END $$;
REVOKE ALL ON ALL TABLES IN SCHEMA engine_v2_mike_github_claim_fixture FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA engine_v2_mike_github_claim_fixture FROM PUBLIC;
GRANT USAGE ON SCHEMA engine_v2_mike_github_claim_fixture TO mike_github_intake_fixture;
GRANT EXECUTE ON FUNCTION engine_v2_mike_github_claim_fixture.claim_and_debit(integer,text,text,text,text,text,text,text,text) TO mike_github_intake_fixture;
RESET ROLE;
COMMIT;
