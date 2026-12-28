-- Disposable localhost PostgreSQL 17 only. Synthetic provider effect; no live migration.
BEGIN;
DO $$ BEGIN
 IF current_setting('mike.provider_commit_disposable_fixture',true) IS DISTINCT FROM 'yes'
 OR current_database()<>'postgres' OR current_user<>'postgres'
 OR current_setting('server_version_num')::int/10000<>17
 OR to_regnamespace('mike_provider_commit_fixture') IS NOT NULL
 THEN RAISE EXCEPTION 'disposable provider commit fixture required'; END IF;
END $$;
CREATE ROLE mike_provider_fixture_owner NOLOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION;
CREATE ROLE mike_provider_fixture_operator LOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION CONNECTION LIMIT 2 PASSWORD 'fixture-provider-operator-only';
CREATE ROLE mike_provider_fixture_observer LOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION CONNECTION LIMIT 1 PASSWORD 'fixture-provider-observer-only';
ALTER ROLE mike_provider_fixture_observer SET default_transaction_read_only=on;
CREATE SCHEMA mike_provider_commit_fixture AUTHORIZATION mike_provider_fixture_owner;
REVOKE ALL ON SCHEMA mike_provider_commit_fixture FROM PUBLIC;
SET LOCAL ROLE mike_provider_fixture_owner;
SET LOCAL search_path=mike_provider_commit_fixture,pg_catalog;
CREATE TABLE claim(
 scope text PRIMARY KEY CHECK(scope='mike:8019:disposable'),
 grant_digest text NOT NULL CHECK(grant_digest~'^[0-9a-f]{64}$'),
 manifest_digest text NOT NULL CHECK(manifest_digest~'^[0-9a-f]{64}$'),
 release_digest text NOT NULL CHECK(release_digest~'^[0-9a-f]{64}$'),
 slot integer NOT NULL CHECK(slot=1),
 nonce text NOT NULL UNIQUE CHECK(nonce~'^[0-9a-f]{64}$'),
 challenge_digest text NOT NULL CHECK(challenge_digest~'^[0-9a-f]{64}$'),
 proof_digest text NOT NULL CHECK(proof_digest~'^[0-9a-f]{64}$')
);
CREATE TABLE effect(
 scope text PRIMARY KEY REFERENCES claim(scope),
 value integer NOT NULL CHECK(value=1)
);
CREATE TABLE journal(
 scope text PRIMARY KEY REFERENCES effect(scope),
 effect_value integer NOT NULL CHECK(effect_value=1),
 txid text NOT NULL CHECK(txid~'^[0-9]+$'),
 recorded_at_ms bigint NOT NULL CHECK(recorded_at_ms>0)
);
ALTER TABLE claim ENABLE ROW LEVEL SECURITY;
ALTER TABLE claim FORCE ROW LEVEL SECURITY;
ALTER TABLE effect ENABLE ROW LEVEL SECURITY;
ALTER TABLE effect FORCE ROW LEVEL SECURITY;
ALTER TABLE journal ENABLE ROW LEVEL SECURITY;
ALTER TABLE journal FORCE ROW LEVEL SECURITY;
CREATE POLICY owner_claim_select ON claim FOR SELECT TO mike_provider_fixture_owner USING(true);
CREATE POLICY owner_effect_select ON effect FOR SELECT TO mike_provider_fixture_owner USING(true);
CREATE POLICY owner_effect_insert ON effect FOR INSERT TO mike_provider_fixture_owner WITH CHECK(true);
CREATE POLICY owner_journal_select ON journal FOR SELECT TO mike_provider_fixture_owner USING(true);
CREATE POLICY owner_journal_insert ON journal FOR INSERT TO mike_provider_fixture_owner WITH CHECK(true);
-- Lock-free duplicate arbitration is enforced by the unique effect insertion.
-- The synthetic effect and journal are in the same transaction, no partial success.
CREATE FUNCTION apply_fixture(g text,m text,r text,s integer,n text,ch text,p text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,mike_provider_commit_fixture,pg_temp AS $$
DECLARE c claim%ROWTYPE;
BEGIN
 IF session_user<>'mike_provider_fixture_operator' THEN RETURN false; END IF;
 SELECT * INTO c FROM claim WHERE scope='mike:8019:disposable' AND grant_digest=g AND manifest_digest=m AND release_digest=r AND slot=s AND nonce=n AND challenge_digest=ch AND proof_digest=p;
 IF NOT FOUND THEN RETURN false; END IF;
 INSERT INTO effect(scope,value) VALUES(c.scope,1) ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN RETURN false; END IF;
 INSERT INTO journal(scope,effect_value,txid,recorded_at_ms) VALUES(c.scope,1,pg_current_xact_id()::text,floor(extract(epoch FROM clock_timestamp())*1000)::bigint);
 RETURN true;
END $$;
CREATE FUNCTION observe_fixture(g text,m text,r text,s integer,n text,ch text,p text)
RETURNS jsonb LANGUAGE sql STABLE STRICT SECURITY DEFINER SET search_path=pg_catalog,mike_provider_commit_fixture,pg_temp AS $$
 SELECT jsonb_build_object('scope',c.scope,'grantDigest',c.grant_digest,'manifestDigest',c.manifest_digest,'releaseDigest',c.release_digest,'slot',c.slot,'nonce',c.nonce,'challengeDigest',c.challenge_digest,'proofDigest',c.proof_digest,'effectValue',e.value,'txid',j.txid,'recordedAtMs',j.recorded_at_ms)
 FROM claim c JOIN effect e USING(scope) JOIN journal j USING(scope)
 WHERE session_user='mike_provider_fixture_observer' AND current_setting('transaction_read_only')='on'
 AND c.scope='mike:8019:disposable' AND c.grant_digest=g AND c.manifest_digest=m AND c.release_digest=r AND c.slot=s AND c.nonce=n AND c.challenge_digest=ch AND c.proof_digest=p AND j.effect_value=e.value
$$;
REVOKE ALL ON ALL TABLES IN SCHEMA mike_provider_commit_fixture FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA mike_provider_commit_fixture FROM PUBLIC;
GRANT USAGE ON SCHEMA mike_provider_commit_fixture TO mike_provider_fixture_operator,mike_provider_fixture_observer;
GRANT EXECUTE ON FUNCTION apply_fixture(text,text,text,integer,text,text,text) TO mike_provider_fixture_operator;
GRANT EXECUTE ON FUNCTION observe_fixture(text,text,text,integer,text,text,text) TO mike_provider_fixture_observer;
RESET ROLE;
INSERT INTO mike_provider_commit_fixture.claim VALUES('mike:8019:disposable',repeat('a',64),repeat('b',64),repeat('c',64),1,repeat('d',64),repeat('e',64),repeat('f',64));
COMMIT;
