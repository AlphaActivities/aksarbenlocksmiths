-- Disposable PostgreSQL 17 CI only. Never apply to Alpha Dev.
BEGIN;
DO $$ BEGIN
 IF current_setting('mike.rpc_replay_disposable_fixture',true) IS DISTINCT FROM 'yes'
 OR current_database()<>'postgres' OR current_user<>'postgres'
 OR current_setting('server_version_num')::int/10000<>17
 OR to_regclass('engine_v2_mike_rpc_replay_fixture.attempt') IS NULL
 THEN RAISE EXCEPTION 'disposable observer fixture required'; END IF;
END $$;
CREATE ROLE mike_rpc_fixture_observer LOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION CONNECTION LIMIT 1 PASSWORD 'fixture-observation-only';
ALTER ROLE mike_rpc_fixture_observer SET default_transaction_read_only=on;
SET LOCAL ROLE mike_rpc_fixture_owner;
CREATE FUNCTION engine_v2_mike_rpc_replay_fixture.observe_attempt(
 g text,m text,r text,s integer,n text,ch text,p text)
RETURNS jsonb LANGUAGE sql STABLE STRICT SECURITY DEFINER
SET search_path=pg_catalog,pg_temp AS $$
 SELECT jsonb_build_object('scope',u.scope,'grantDigest',u.grant_digest,
 'manifestDigest',u.manifest_digest,'releaseDigest',u.release_digest,
 'slot',a.slot,'nonce',a.nonce,'challengeDigest',a.challenge_digest,
 'proofDigest',a.proof_digest,'receiptDigest',a.receipt_digest,
 'resultDigest',t.result_digest,'position',u.next_slot,'state',u.state,'total',u.total_slots)
 FROM engine_v2_mike_rpc_replay_fixture.run_scope u
 JOIN engine_v2_mike_rpc_replay_fixture.attempt a USING(scope)
 JOIN engine_v2_mike_rpc_replay_fixture.slot_plan t USING(scope,slot)
 WHERE session_user='mike_rpc_fixture_observer'
 AND current_setting('transaction_read_only')='on'
 AND u.scope='mike:8019' AND u.grant_digest=g AND u.manifest_digest=m AND u.release_digest=r
 AND a.slot=s AND a.nonce=n AND a.challenge_digest=ch AND a.proof_digest=p
$$;
REVOKE ALL ON FUNCTION engine_v2_mike_rpc_replay_fixture.observe_attempt(text,text,text,integer,text,text,text) FROM PUBLIC;
GRANT USAGE ON SCHEMA engine_v2_mike_rpc_replay_fixture TO mike_rpc_fixture_observer;
GRANT EXECUTE ON FUNCTION engine_v2_mike_rpc_replay_fixture.observe_attempt(text,text,text,integer,text,text,text) TO mike_rpc_fixture_observer;
COMMIT;
