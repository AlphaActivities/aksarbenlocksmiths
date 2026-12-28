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
SET LOCAL search_path=engine_v2_mike_rpc_replay_fixture,pg_catalog;
CREATE TABLE receipt_archive(
 digest text PRIMARY KEY REFERENCES attempt(receipt_digest),
 body text NOT NULL CHECK(octet_length(body) BETWEEN 1 AND 2048 AND
 encode(sha256(convert_to(body,'UTF8')),'hex')=digest)
);
ALTER TABLE receipt_archive ENABLE ROW LEVEL SECURITY;
ALTER TABLE receipt_archive FORCE ROW LEVEL SECURITY;
CREATE POLICY archive_insert ON receipt_archive FOR INSERT TO mike_rpc_fixture_owner WITH CHECK(true);
CREATE POLICY archive_read ON receipt_archive FOR SELECT TO mike_rpc_fixture_owner USING(true);
REVOKE EXECUTE ON FUNCTION finish_rpc(text,text,text,text,integer,text,text,text,text,text) FROM mike_rpc_fixture_finisher;
-- Signature verification remains with the trusted fixture finisher and independent reader.
CREATE FUNCTION finish_archived(sc text,g text,m text,r text,s integer,n text,ch text,p text,res text,d text,b text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,engine_v2_mike_rpc_replay_fixture,pg_temp AS $$
BEGIN
 IF session_user<>'mike_rpc_fixture_finisher' OR b IS NULL OR octet_length(b)>2048
 OR (b::jsonb->'payload') IS DISTINCT FROM jsonb_build_object('scope',sc,'grantDigest',g,'manifestDigest',m,'releaseDigest',r,
 'slot',s,'nonce',n,'challengeDigest',ch,'proofDigest',p,'resultDigest',res)
 THEN RETURN false; END IF;
 IF NOT finish_rpc(sc,g,m,r,s,n,ch,p,res,d) THEN RETURN false; END IF;
 INSERT INTO receipt_archive(digest,body) VALUES(d,b);
 RETURN true;
END $$;
CREATE FUNCTION read_archived(g text,m text,r text,s integer,n text,ch text,p text)
RETURNS text LANGUAGE sql STABLE STRICT SECURITY DEFINER SET search_path=pg_catalog,engine_v2_mike_rpc_replay_fixture,pg_temp AS $$
 SELECT body FROM receipt_archive WHERE digest=(observe_attempt(g,m,r,s,n,ch,p)->>'receiptDigest')
$$;
REVOKE ALL ON FUNCTION finish_archived(text,text,text,text,integer,text,text,text,text,text,text),read_archived(text,text,text,integer,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION finish_archived(text,text,text,text,integer,text,text,text,text,text,text) TO mike_rpc_fixture_finisher;
GRANT EXECUTE ON FUNCTION read_archived(text,text,text,integer,text,text,text) TO mike_rpc_fixture_observer;
COMMIT;
