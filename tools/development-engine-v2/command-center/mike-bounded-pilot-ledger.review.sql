-- Disposable PostgreSQL review fixture ONLY. Never apply to Alpha Dev.
-- Separate namespace; does not touch the installed strict capacity ledger.
-- No activation function, runtime login, execution function, reset or refund.
BEGIN;
DO $$ BEGIN IF current_setting('mike.pilot_disposable_fixture',true) IS DISTINCT FROM 'yes' THEN RAISE EXCEPTION 'disposable fixture opt-in required'; END IF; END $$;
CREATE ROLE mike_pilot_owner_review NOLOGIN NOINHERIT NOBYPASSRLS;
CREATE ROLE mike_pilot_debit_review NOLOGIN NOINHERIT NOBYPASSRLS;
CREATE ROLE mike_pilot_attest_review NOLOGIN NOINHERIT NOBYPASSRLS;
CREATE SCHEMA engine_v2_mike_pilot_review AUTHORIZATION mike_pilot_owner_review;
REVOKE ALL ON SCHEMA engine_v2_mike_pilot_review FROM PUBLIC;
SET LOCAL ROLE mike_pilot_owner_review;
-- Ordered dimensions: DB bytes, file bytes, requests, steps, browser ms,
-- egress bytes, peak workflow state bytes. These are conservative proposed
-- fixture ceilings, not a live entitlement, provider meter or assignment estimate.
CREATE FUNCTION engine_v2_mike_pilot_review.valid_budget(v bigint[])
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $$
 SELECT coalesce(array_ndims(v)=1 AND array_lower(v,1)=1 AND cardinality(v)=7
  AND array_position(v,NULL) IS NULL AND
  v[1] BETWEEN 0 AND 5000000 AND v[2] BETWEEN 0 AND 5000000 AND
  v[3] BETWEEN 0 AND 100 AND v[4] BETWEEN 0 AND 30 AND
  v[5] BETWEEN 0 AND 120000 AND v[6] BETWEEN 0 AND 10000000 AND
  v[7] BETWEEN 0 AND 1000000,false)
$$;
CREATE TABLE engine_v2_mike_pilot_review.pilot(
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 assignment_id text NOT NULL DEFAULT '8019' CHECK(assignment_id='8019'),
 project_ref text NOT NULL DEFAULT 'zkmpjxqalntloinlaxmh' CHECK(project_ref='zkmpjxqalntloinlaxmh'),
 candidate_sha text NOT NULL DEFAULT 'd39a24009d420f00e1d9bc6b0715f4a326a32069'
 CHECK(candidate_sha='d39a24009d420f00e1d9bc6b0715f4a326a32069'),
 enabled boolean NOT NULL DEFAULT false, retired boolean NOT NULL DEFAULT false,
 grant_digest text CHECK(grant_digest ~ '^[0-9a-f]{64}$'),
 manifest_digest text CHECK(manifest_digest ~ '^[0-9a-f]{64}$'),
 scope_digest text CHECK(scope_digest ~ '^[0-9a-f]{64}$'),
 risk_digest text CHECK(risk_digest ~ '^[0-9a-f]{64}$'),
 enforcement_digest text CHECK(enforcement_digest ~ '^[0-9a-f]{64}$'),
 expires_at timestamptz, budget bigint[] NOT NULL DEFAULT ARRAY[0,0,0,0,0,0,0]::bigint[],
 CHECK(engine_v2_mike_pilot_review.valid_budget(budget)),
 CHECK(NOT enabled OR (NOT retired AND grant_digest IS NOT NULL AND manifest_digest IS NOT NULL
 AND scope_digest IS NOT NULL AND risk_digest IS NOT NULL AND enforcement_digest IS NOT NULL AND expires_at IS NOT NULL))
);
INSERT INTO engine_v2_mike_pilot_review.pilot DEFAULT VALUES;
CREATE TABLE engine_v2_mike_pilot_review.operation (
 slot integer PRIMARY KEY CHECK(slot BETWEEN 1 AND 12),
 operation_id text NOT NULL UNIQUE CHECK(operation_id ~ '^[a-z][a-z0-9_]{0,63}$'),
 operation_digest text NOT NULL UNIQUE CHECK(operation_digest ~ '^[0-9a-f]{64}$'),
 budget bigint[] NOT NULL CHECK(engine_v2_mike_pilot_review.valid_budget(budget)),
 CHECK(0 < ANY(budget))
);
CREATE TABLE engine_v2_mike_pilot_review.debit (
 slot integer PRIMARY KEY REFERENCES engine_v2_mike_pilot_review.operation(slot),
 request_id text NOT NULL UNIQUE CHECK(request_id ~ '^mike-pilot-[0-9a-f]{64}-[0-9]{1,2}$'),
 operation_digest text NOT NULL UNIQUE CHECK(operation_digest ~ '^[0-9a-f]{64}$'),
 budget bigint[] NOT NULL CHECK(engine_v2_mike_pilot_review.valid_budget(budget)),
 debited_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 outcome text CHECK(outcome IN ('success','failure')),
 terminal_digest text UNIQUE CHECK(terminal_digest ~ '^[0-9a-f]{64}$'),
 terminal_at timestamptz,
 browser_session_digest text UNIQUE CHECK(browser_session_digest ~ '^[0-9a-f]{64}$'),
 browser_closure_digest text UNIQUE CHECK(browser_closure_digest ~ '^[0-9a-f]{64}$'),
 browser_duration_ms bigint CHECK(browser_duration_ms>=0),
 CHECK((outcome IS NULL AND terminal_digest IS NULL AND terminal_at IS NULL)
   OR (outcome IS NOT NULL AND terminal_digest IS NOT NULL AND terminal_at IS NOT NULL))
);
-- Just three private tables; forced RLS with sole owner-only policies.
ALTER TABLE engine_v2_mike_pilot_review.pilot ENABLE ROW LEVEL SECURITY;
ALTER TABLE engine_v2_mike_pilot_review.pilot FORCE ROW LEVEL SECURITY;
ALTER TABLE engine_v2_mike_pilot_review.operation ENABLE ROW LEVEL SECURITY;
ALTER TABLE engine_v2_mike_pilot_review.operation FORCE ROW LEVEL SECURITY;
ALTER TABLE engine_v2_mike_pilot_review.debit ENABLE ROW LEVEL SECURITY;
ALTER TABLE engine_v2_mike_pilot_review.debit FORCE ROW LEVEL SECURITY;
CREATE POLICY owner_only ON engine_v2_mike_pilot_review.pilot TO mike_pilot_owner_review USING(true) WITH CHECK(true);
CREATE POLICY owner_only ON engine_v2_mike_pilot_review.operation TO mike_pilot_owner_review USING(true) WITH CHECK(true);
CREATE POLICY owner_only ON engine_v2_mike_pilot_review.debit TO mike_pilot_owner_review USING(true) WITH CHECK(true);
-- Atomically spend the exact pre-approved slot ONCE. A duplicate returns false,
-- even if a previous response was lost. No caller-supplied costs, no refund.
CREATE FUNCTION engine_v2_mike_pilot_review.debit_once(g text,m text,s integer,op text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE p engine_v2_mike_pilot_review.pilot%ROWTYPE; o engine_v2_mike_pilot_review.operation%ROWTYPE; i integer; spent bigint;
BEGIN
 SELECT * INTO p FROM engine_v2_mike_pilot_review.pilot WHERE singleton FOR UPDATE;
 IF p.enabled IS DISTINCT FROM true OR p.retired OR p.expires_at<=clock_timestamp()
 OR g IS DISTINCT FROM p.grant_digest OR m IS DISTINCT FROM p.manifest_digest THEN RETURN false; END IF;
 SELECT * INTO o FROM engine_v2_mike_pilot_review.operation WHERE slot=s;
 IF NOT FOUND OR op IS DISTINCT FROM o.operation_digest THEN RETURN false; END IF;
 IF EXISTS(SELECT 1 FROM engine_v2_mike_pilot_review.debit WHERE slot=s OR outcome IS DISTINCT FROM 'success')
 OR s IS DISTINCT FROM (SELECT coalesce(max(slot),0)+1 FROM engine_v2_mike_pilot_review.debit) THEN RETURN false; END IF;
 FOR i IN 1..7 LOOP
  SELECT coalesce(sum(d.budget[i]),0) INTO spent FROM engine_v2_mike_pilot_review.debit d;
  IF spent+o.budget[i]>p.budget[i] THEN RETURN false; END IF;
 END LOOP;
 INSERT INTO engine_v2_mike_pilot_review.debit(slot,request_id,operation_digest,budget)
 VALUES(s,'mike-pilot-'||g||'-'||s,o.operation_digest,o.budget);
 RETURN true;
END $$;
-- Only the independently controlled attestation role may record terminal proof.
-- Proof verification is external, not performed by this SQL fixture. Success
-- requires exact matched browser closure for a browser-bearing slot. Failure or
-- ambiguity never frees any bytes or authorizes another slot.
CREATE FUNCTION engine_v2_mike_pilot_review.attest_terminal(g text,s integer,op text,result text,
 proof text,finished timestamptz,session_hash text,closure_hash text,duration_ms bigint)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE p engine_v2_mike_pilot_review.pilot%ROWTYPE; d engine_v2_mike_pilot_review.debit%ROWTYPE;
BEGIN
 SELECT * INTO p FROM engine_v2_mike_pilot_review.pilot WHERE singleton FOR UPDATE;
 IF g IS NULL OR g IS DISTINCT FROM p.grant_digest THEN RETURN false; END IF;
 SELECT * INTO d FROM engine_v2_mike_pilot_review.debit WHERE slot=s;
 IF NOT FOUND OR op IS DISTINCT FROM d.operation_digest OR d.outcome IS NOT NULL
 OR result IS NULL OR result NOT IN ('success','failure') OR proof IS NULL OR proof !~ '^[0-9a-f]{64}$'
 OR finished IS NULL OR finished<d.debited_at OR finished>clock_timestamp() THEN RETURN false; END IF;
 IF d.budget[5]>0 AND result='success' THEN
  IF session_hash IS NULL OR session_hash !~ '^[0-9a-f]{64}$' OR closure_hash IS NULL OR closure_hash !~ '^[0-9a-f]{64}$'
   OR duration_ms IS NULL OR duration_ms<0 OR duration_ms>d.budget[5] THEN RETURN false; END IF;
 ELSIF session_hash IS NOT NULL OR closure_hash IS NOT NULL OR duration_ms IS NOT NULL THEN RETURN false;
 END IF;
 IF EXISTS(SELECT 1 FROM engine_v2_mike_pilot_review.debit WHERE terminal_digest=proof
  OR browser_session_digest=session_hash OR browser_closure_digest=closure_hash) THEN RETURN false; END IF;
 UPDATE engine_v2_mike_pilot_review.debit SET outcome=result,terminal_digest=proof,terminal_at=finished,
 browser_session_digest=session_hash,browser_closure_digest=closure_hash,browser_duration_ms=duration_ms WHERE slot=s;
 RETURN true;
END $$;
REVOKE ALL ON ALL TABLES IN SCHEMA engine_v2_mike_pilot_review FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA engine_v2_mike_pilot_review FROM PUBLIC;
GRANT USAGE ON SCHEMA engine_v2_mike_pilot_review TO mike_pilot_debit_review,mike_pilot_attest_review;
GRANT EXECUTE ON FUNCTION engine_v2_mike_pilot_review.debit_once(text,text,integer,text) TO mike_pilot_debit_review;
GRANT EXECUTE ON FUNCTION engine_v2_mike_pilot_review.attest_terminal(text,integer,text,text,text,timestamptz,text,text,bigint) TO mike_pilot_attest_review;
RESET ROLE;
COMMIT;
