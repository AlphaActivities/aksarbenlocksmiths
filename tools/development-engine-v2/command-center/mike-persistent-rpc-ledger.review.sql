-- DISPOSABLE CI FIXTURE ONLY. Not a migration, do not apply to Alpha Dev.
BEGIN;
DO $$ BEGIN
 IF current_setting('mike.rpc_replay_disposable_fixture',true) IS DISTINCT FROM 'yes'
    OR current_database() <> 'postgres' THEN
  RAISE EXCEPTION 'disposable RPC replay fixture opt-in required';
 END IF;
 IF EXISTS(SELECT FROM pg_namespace WHERE nspname='engine_v2_mike_rpc_replay_fixture')
    OR EXISTS(SELECT FROM pg_roles WHERE rolname IN ('mike_rpc_fixture_owner','mike_rpc_fixture_issuer','mike_rpc_fixture_finisher')) THEN
  RAISE EXCEPTION 'fixture namespace or role collision';
 END IF;
END $$;
CREATE ROLE mike_rpc_fixture_owner NOLOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION;
CREATE ROLE mike_rpc_fixture_issuer LOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD 'disposable-rpc-issuer-only';
CREATE ROLE mike_rpc_fixture_finisher LOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD 'disposable-rpc-finisher-only';
CREATE SCHEMA engine_v2_mike_rpc_replay_fixture AUTHORIZATION mike_rpc_fixture_owner;
REVOKE ALL ON SCHEMA engine_v2_mike_rpc_replay_fixture FROM PUBLIC;
SET LOCAL ROLE mike_rpc_fixture_owner;
-- Unqualified fixture DDL must create in the private schema, not pg_catalog.
SET LOCAL search_path=engine_v2_mike_rpc_replay_fixture,pg_catalog;

CREATE TABLE run_scope(
 scope text PRIMARY KEY CHECK (scope='mike:8019'),
 grant_digest text NOT NULL CHECK (grant_digest ~ '^[a-f0-9]{64}$'),
 manifest_digest text NOT NULL CHECK (manifest_digest ~ '^[a-f0-9]{64}$'),
 release_digest text NOT NULL CHECK (release_digest ~ '^[a-f0-9]{64}$'),
 total_slots integer NOT NULL CHECK (total_slots BETWEEN 1 AND 12),
 next_slot integer NOT NULL DEFAULT 1 CHECK(next_slot BETWEEN 1 AND 13),
 state text NOT NULL DEFAULT 'ready' CHECK(state IN ('ready','held','complete'))
);
CREATE TABLE slot_plan(
 scope text REFERENCES run_scope(scope),
 slot integer CHECK(slot BETWEEN 1 AND 12),
 operation text NOT NULL CHECK(operation IN ('publishBatch','lookup','reserve','resume','recordTerminal','settle','debitOnce','attestTerminal')),
 args_digest text NOT NULL CHECK(args_digest ~ '^[a-f0-9]{64}$'),
 catalog_digest text NOT NULL CHECK(catalog_digest ~ '^[a-f0-9]{64}$'),
 result_digest text NOT NULL CHECK(result_digest ~ '^[a-f0-9]{64}$'),
 PRIMARY KEY(scope,slot), UNIQUE(scope,operation,args_digest)
);
CREATE TABLE attempt(
 scope text,
 slot integer,
 nonce text NOT NULL UNIQUE CHECK(nonce ~ '^[a-f0-9]{64}$'),
 challenge_digest text NOT NULL UNIQUE CHECK(challenge_digest ~ '^[a-f0-9]{64}$'),
 proof_digest text NOT NULL UNIQUE CHECK(proof_digest ~ '^[a-f0-9]{64}$'),
 claimed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 receipt_digest text UNIQUE CHECK(receipt_digest ~ '^[a-f0-9]{64}$'),
 finished_at timestamptz,
 PRIMARY KEY(scope,slot),
 FOREIGN KEY(scope,slot) REFERENCES slot_plan(scope,slot),
 CHECK((receipt_digest IS NULL)=(finished_at IS NULL))
);
ALTER TABLE run_scope ENABLE ROW LEVEL SECURITY;
ALTER TABLE run_scope FORCE ROW LEVEL SECURITY;
CREATE POLICY fixture_owner_scope ON run_scope FOR ALL TO mike_rpc_fixture_owner USING(true) WITH CHECK(true);
ALTER TABLE slot_plan ENABLE ROW LEVEL SECURITY;
ALTER TABLE slot_plan FORCE ROW LEVEL SECURITY;
CREATE POLICY fixture_owner_plan ON slot_plan FOR ALL TO mike_rpc_fixture_owner USING(true) WITH CHECK(true);
ALTER TABLE attempt ENABLE ROW LEVEL SECURITY;
ALTER TABLE attempt FORCE ROW LEVEL SECURITY;
CREATE POLICY fixture_owner_attempt ON attempt FOR ALL TO mike_rpc_fixture_owner USING(true) WITH CHECK(true);
REVOKE ALL ON ALL TABLES IN SCHEMA engine_v2_mike_rpc_replay_fixture FROM PUBLIC;

-- The row lock serializes all claims for the same assignment, across any number
-- of processes. A reissued grant cannot replace this scope through this API.
CREATE FUNCTION claim_rpc(sc text,g text,m text,r text,s integer,o text,a text,c text,n text,ch text,p text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,engine_v2_mike_rpc_replay_fixture,pg_temp AS $$
DECLARE v run_scope%ROWTYPE;
BEGIN
 IF session_user <> 'mike_rpc_fixture_issuer' THEN RETURN false; END IF;
 SELECT * INTO v FROM run_scope WHERE scope=sc FOR UPDATE;
 IF NOT FOUND OR v.grant_digest IS DISTINCT FROM g OR v.manifest_digest IS DISTINCT FROM m
    OR v.release_digest IS DISTINCT FROM r OR v.state<>'ready' OR v.next_slot IS DISTINCT FROM s OR s>v.total_slots
    OR NOT EXISTS(SELECT FROM slot_plan WHERE scope=sc AND slot=s AND operation=o AND args_digest=a AND catalog_digest=c)
    OR n IS NULL OR ch IS NULL OR p IS NULL OR n !~ '^[a-f0-9]{64}$' OR ch !~ '^[a-f0-9]{64}$' OR p !~ '^[a-f0-9]{64}$'
 THEN RETURN false; END IF;
 INSERT INTO attempt(scope,slot,nonce,challenge_digest,proof_digest) VALUES(sc,s,n,ch,p) ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE run_scope SET state='held' WHERE scope=sc;
 RETURN true;
END $$;

-- No timeout, reset, retry, delete, reassignment or forced release function.
-- Only a separately authenticated finisher can complete the exact held record.
-- It must verify the independent signed receipt in the application boundary.
CREATE FUNCTION finish_rpc(sc text,g text,m text,r text,s integer,n text,ch text,p text,res text,receipt text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,engine_v2_mike_rpc_replay_fixture,pg_temp AS $$
DECLARE v run_scope%ROWTYPE;
BEGIN
 IF session_user <> 'mike_rpc_fixture_finisher' THEN RETURN false; END IF;
 SELECT * INTO v FROM run_scope WHERE scope=sc FOR UPDATE;
 IF NOT FOUND OR v.grant_digest IS DISTINCT FROM g OR v.manifest_digest IS DISTINCT FROM m
    OR v.release_digest IS DISTINCT FROM r OR v.state<>'held' OR v.next_slot IS DISTINCT FROM s
    OR NOT EXISTS(SELECT FROM slot_plan WHERE scope=sc AND slot=s AND result_digest=res)
    OR receipt IS NULL OR receipt !~ '^[a-f0-9]{64}$'
 THEN RETURN false; END IF;
 UPDATE attempt SET receipt_digest=receipt,finished_at=clock_timestamp()
   WHERE scope=sc AND slot=s AND nonce=n AND challenge_digest=ch AND proof_digest=p AND receipt_digest IS NULL;
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE run_scope SET next_slot=s+1,state=CASE WHEN s=total_slots THEN 'complete' ELSE 'ready' END WHERE scope=sc;
 RETURN true;
END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA engine_v2_mike_rpc_replay_fixture FROM PUBLIC;
GRANT USAGE ON SCHEMA engine_v2_mike_rpc_replay_fixture TO mike_rpc_fixture_issuer,mike_rpc_fixture_finisher;
GRANT EXECUTE ON FUNCTION claim_rpc(text,text,text,text,integer,text,text,text,text,text,text) TO mike_rpc_fixture_issuer;
GRANT EXECUTE ON FUNCTION finish_rpc(text,text,text,text,integer,text,text,text,text,text) TO mike_rpc_fixture_finisher;
COMMIT;
