-- DORMANT INSTALLATION CANDIDATE. Not an approved live migration.
-- Installation only, no runtime login, no grant, no activation, no storage policy
-- change; separate independently signed source-bound installation permit required.
-- No fixture credential or freely settable GUC is accepted as authorization.
-- Run only through separately approved installer; this source alone is not that installer.
BEGIN;
SET LOCAL search_path=pg_catalog,pg_temp;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='30s';
SET LOCAL createrole_self_grant='';
SELECT pg_advisory_xact_lock(1840098019,48);
DO $$ BEGIN
 IF current_setting('server_version_num')::int<160000 OR current_database()<>'postgres'
 OR current_user<>session_user OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=current_user AND rolcreaterole AND NOT rolsuper)
 OR NOT has_database_privilege(current_user,current_database(),'CREATE')
 THEN RAISE EXCEPTION 'restricted route migration principal required'; END IF;
 IF to_regnamespace('engine_v2_mike_github_route') IS NOT NULL OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('mike_route_owner','mike_route_claim','mike_route_observe','mike_route_mediator'))
 THEN RAISE EXCEPTION 'route namespace or role collision'; END IF;
 IF to_regclass('engine_v2_mike_capacity.state') IS NULL OR to_regclass('engine_v2_mike_capacity.batch') IS NULL OR to_regclass('engine_v2_mike_capacity.reservation') IS NULL OR to_regclass('engine_v2_mike_capacity.installation_receipt') IS NULL
 THEN RAISE EXCEPTION 'existing capacity ledger prerequisites absent'; END IF;
 IF (SELECT count(*) FROM engine_v2_mike_capacity.state)<>1
 OR (SELECT count(*) FROM engine_v2_mike_capacity.state WHERE singleton AND NOT enabled AND NOT retired AND pin IS NULL AND batch_id IS NULL)<>1
 OR EXISTS(SELECT 1 FROM engine_v2_mike_capacity.batch) OR EXISTS(SELECT 1 FROM engine_v2_mike_capacity.reservation)
 OR (SELECT count(*) FROM engine_v2_mike_capacity.installation_receipt)<>1
 THEN RAISE EXCEPTION 'existing capacity ledger is not at dormant checkpoint'; END IF;
 IF NOT EXISTS(SELECT 1 FROM storage.buckets WHERE id='alpha-v2-mike-evidence' AND public IS FALSE) THEN RAISE EXCEPTION 'private evidence bucket required'; END IF;
END $$;
CREATE ROLE mike_route_owner NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
CREATE ROLE mike_route_claim NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
CREATE ROLE mike_route_observe NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
CREATE ROLE mike_route_mediator NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
GRANT mike_route_owner TO CURRENT_USER WITH SET TRUE, INHERIT FALSE;
CREATE SCHEMA engine_v2_mike_github_route AUTHORIZATION mike_route_owner;
SET LOCAL ROLE mike_route_owner;
ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
CREATE TABLE engine_v2_mike_github_route.installation(singleton bool PRIMARY KEY CHECK(singleton),assignment text NOT NULL CHECK(assignment='8019'),enabled bool NOT NULL CHECK(NOT enabled),schema_revision int NOT NULL CHECK(schema_revision=1));
INSERT INTO engine_v2_mike_github_route.installation VALUES(true,'8019',false,1);
ALTER TABLE engine_v2_mike_github_route.installation ENABLE ROW LEVEL SECURITY;
ALTER TABLE engine_v2_mike_github_route.installation FORCE ROW LEVEL SECURITY;
CREATE POLICY owner_only ON engine_v2_mike_github_route.installation TO mike_route_owner USING(true) WITH CHECK(true);
CREATE TABLE engine_v2_mike_github_route.reservation(
 singleton bool PRIMARY KEY DEFAULT true CHECK(singleton), plan_digest text UNIQUE NOT NULL CHECK(plan_digest ~ '^[a-f0-9]{64}$'),
 grant_digest text NOT NULL CHECK(grant_digest ~ '^[a-f0-9]{64}$'), expires_at timestamptz NOT NULL, revoked bool NOT NULL DEFAULT false,
 CONSTRAINT dormant_reservation_no_rows CHECK (false));
CREATE TABLE engine_v2_mike_github_route.operation(
 slot int PRIMARY KEY CHECK(slot BETWEEN 1 AND 64), digest text UNIQUE NOT NULL CHECK(digest ~ '^[a-f0-9]{64}$'),
 kind text NOT NULL, budget bigint[] NOT NULL,
 CONSTRAINT dormant_operation_no_rows CHECK (false),
 claimed_at timestamptz, jti_digest text UNIQUE CHECK(jti_digest ~ '^[a-f0-9]{64}$'), binding_digest text CHECK(binding_digest ~ '^[a-f0-9]{64}$'), lease_digest text UNIQUE CHECK(lease_digest ~ '^[a-f0-9]{64}$'), observed_at timestamptz, consumed_at timestamptz, request_digest text CHECK(request_digest ~ '^[a-f0-9]{64}$'), terminal_digest text UNIQUE, terminal_at timestamptz,
 CHECK((terminal_at IS NULL AND terminal_digest IS NULL) OR (terminal_at IS NOT NULL AND terminal_digest ~ '^[a-f0-9]{64}$' AND claimed_at IS NOT NULL AND terminal_at>=claimed_at)));
ALTER TABLE engine_v2_mike_github_route.reservation ENABLE ROW LEVEL SECURITY;
ALTER TABLE engine_v2_mike_github_route.reservation FORCE ROW LEVEL SECURITY;
ALTER TABLE engine_v2_mike_github_route.operation ENABLE ROW LEVEL SECURITY;
ALTER TABLE engine_v2_mike_github_route.operation FORCE ROW LEVEL SECURITY;
CREATE POLICY owner_only ON engine_v2_mike_github_route.reservation TO mike_route_owner USING(true) WITH CHECK(true);
CREATE POLICY owner_only ON engine_v2_mike_github_route.operation TO mike_route_owner USING(true) WITH CHECK(true);
-- Binding is prepared only by a future reviewed admission migration. This
-- dormant schema cannot hold a scope or activate. No runtime role owns rows.
CREATE TABLE engine_v2_mike_github_route.storage_scope(
 screenshot_slot int PRIMARY KEY CHECK(screenshot_slot BETWEEN 1 AND 6),
 plan_digest text NOT NULL REFERENCES engine_v2_mike_github_route.reservation(plan_digest),
 grant_digest text NOT NULL CHECK(grant_digest ~ '^[a-f0-9]{64}$'),
 run_nonce text NOT NULL CHECK(run_nonce ~ '^[a-f0-9]{64}$'),
 phase text NOT NULL, commit_sha text NOT NULL, version uuid NOT NULL, width int NOT NULL,
 object_key text NOT NULL UNIQUE,
 writer_id uuid NOT NULL, reader_id uuid NOT NULL CHECK(writer_id<>reader_id),
 capture_slot int NOT NULL REFERENCES engine_v2_mike_github_route.operation(slot),
 write_slot int NOT NULL UNIQUE REFERENCES engine_v2_mike_github_route.operation(slot),
 read_slot int NOT NULL UNIQUE REFERENCES engine_v2_mike_github_route.operation(slot),
 capture_operation_digest text NOT NULL CHECK(capture_operation_digest ~ '^[a-f0-9]{64}$'),
 capture_terminal_digest text NOT NULL CHECK(capture_terminal_digest ~ '^[a-f0-9]{64}$'),
 capture_proof_digest text NOT NULL CHECK(capture_proof_digest ~ '^[a-f0-9]{64}$'),
 manifest_digest text NOT NULL CHECK(manifest_digest ~ '^[a-f0-9]{64}$'),
 release_digest text NOT NULL CHECK(release_digest ~ '^[a-f0-9]{64}$'),
 png_digest text NOT NULL CHECK(png_digest ~ '^[a-f0-9]{64}$'),
 png_bytes int NOT NULL CHECK(png_bytes BETWEEN 57 AND 700000),
 write_operation_digest text NOT NULL CHECK(write_operation_digest ~ '^[a-f0-9]{64}$'),
 read_operation_digest text NOT NULL CHECK(read_operation_digest ~ '^[a-f0-9]{64}$'),
 write_request_digest text NOT NULL CHECK(write_request_digest ~ '^[a-f0-9]{64}$'),
 read_request_digest text NOT NULL CHECK(read_request_digest ~ '^[a-f0-9]{64}$'),
 expires_at timestamptz NOT NULL, revoked bool NOT NULL DEFAULT false,
 CHECK(capture_slot<write_slot AND read_slot=write_slot+1),
 CHECK(write_operation_digest<>read_operation_digest AND write_request_digest<>read_request_digest),
 CHECK(phase=CASE WHEN screenshot_slot<=3 THEN 'before' ELSE 'after' END),
 CHECK(commit_sha=CASE WHEN screenshot_slot<=3 THEN '5881856e33b53e849c36d0ba1b9c598ed49f4388' ELSE 'd39a24009d420f00e1d9bc6b0715f4a326a32069' END),
 CHECK(width=(ARRAY[390,820,1440])[((screenshot_slot-1)%3)+1]),
 CHECK(object_key='review-fresh/'||run_nonce||'/'||phase||'/'||commit_sha||'/'||version||'/'||width||'.png'),
 CONSTRAINT dormant_storage_no_rows CHECK(false));
ALTER TABLE engine_v2_mike_github_route.storage_scope ENABLE ROW LEVEL SECURITY;
ALTER TABLE engine_v2_mike_github_route.storage_scope FORCE ROW LEVEL SECURITY;
CREATE POLICY owner_only ON engine_v2_mike_github_route.storage_scope TO mike_route_owner USING(true) WITH CHECK(true);
-- No application role gets execute in the dormant install. Separate reviewed
-- storage owner and auth schema grants are prerequisites, not assumed.
CREATE FUNCTION engine_v2_mike_github_route.storage_allowed(b text,k text,a text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE actor uuid;
BEGIN
 IF b IS DISTINCT FROM 'alpha-v2-mike-evidence' OR a IS NULL OR a NOT IN ('write','read')
 OR NOT EXISTS(SELECT 1 FROM engine_v2_mike_github_route.installation WHERE singleton AND enabled) THEN RETURN false; END IF;
 actor:=auth.uid();
 IF actor IS NULL THEN RETURN false; END IF;
 RETURN EXISTS(
  SELECT 1 FROM engine_v2_mike_github_route.storage_scope s
  JOIN engine_v2_mike_github_route.reservation r ON r.plan_digest=s.plan_digest AND r.grant_digest=s.grant_digest
  JOIN engine_v2_mike_github_route.operation c ON c.slot=s.capture_slot AND c.kind='capture-phase' AND c.digest=s.capture_operation_digest
  JOIN engine_v2_mike_github_route.operation w ON w.slot=s.write_slot AND w.kind='private-create' AND w.digest=s.write_operation_digest
  JOIN engine_v2_mike_github_route.operation q ON q.slot=s.read_slot AND q.kind='private-read' AND q.digest=s.read_operation_digest
  JOIN engine_v2_mike_github_route.operation o ON o.slot=CASE WHEN a='write' THEN s.write_slot ELSE s.read_slot END
  WHERE k=s.object_key AND NOT r.revoked AND NOT s.revoked AND r.expires_at>statement_timestamp() AND s.expires_at>statement_timestamp()
  AND c.terminal_at IS NOT NULL AND c.terminal_digest=s.capture_terminal_digest
  AND o.claimed_at IS NOT NULL AND o.jti_digest IS NOT NULL AND o.binding_digest IS NOT NULL AND o.lease_digest IS NOT NULL
  AND o.observed_at>=o.claimed_at AND o.consumed_at>=o.observed_at AND o.terminal_at IS NULL
  AND NOT EXISTS(SELECT 1 FROM engine_v2_mike_github_route.operation prior WHERE prior.slot<o.slot AND prior.terminal_at IS NULL)
  AND ((a='write' AND actor=s.writer_id AND o.request_digest=s.write_request_digest)
    OR (a='read' AND actor=s.reader_id AND o.request_digest=s.read_request_digest AND w.terminal_at IS NOT NULL AND w.request_digest=s.write_request_digest)));
 EXCEPTION WHEN insufficient_privilege OR undefined_function OR invalid_schema_name THEN RETURN false;
END $$;
-- Deliberately nonfunctional until a separate reviewed activation migration
-- binds the exact signed grant, seven-dimensional provider capacity and route.
-- Never allow the disposable fixture plan to activate the installed schema.
CREATE FUNCTION engine_v2_mike_github_route.reserve(canonical text, expected text) RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$ SELECT false $$;
CREATE FUNCTION engine_v2_mike_github_route.claim(p text,g text,s int,d text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 PERFORM 1 FROM engine_v2_mike_github_route.reservation WHERE singleton AND plan_digest=p AND grant_digest=g AND NOT revoked AND expires_at>clock_timestamp() FOR UPDATE;
 IF NOT FOUND OR EXISTS(SELECT 1 FROM engine_v2_mike_github_route.operation WHERE slot<s AND terminal_at IS NULL) THEN RETURN false; END IF;
 UPDATE engine_v2_mike_github_route.operation SET claimed_at=clock_timestamp() WHERE slot=s AND digest=d AND claimed_at IS NULL AND kind NOT IN ('private-create','private-read');
 RETURN FOUND;
END $$;
CREATE FUNCTION engine_v2_mike_github_route.observe(p text,g text,s int,d text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT EXISTS(SELECT 1 FROM engine_v2_mike_github_route.reservation r CROSS JOIN engine_v2_mike_github_route.operation o WHERE r.plan_digest=p AND r.grant_digest=g AND NOT r.revoked AND r.expires_at>statement_timestamp() AND o.slot=s AND o.digest=d AND o.claimed_at IS NOT NULL AND o.terminal_at IS NULL)
$$;
CREATE FUNCTION engine_v2_mike_github_route.settle(p text,g text,s int,d text,proof text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 PERFORM 1 FROM engine_v2_mike_github_route.reservation WHERE singleton AND plan_digest=p AND grant_digest=g AND NOT revoked AND expires_at>clock_timestamp() FOR UPDATE;
 IF NOT FOUND OR COALESCE(proof,'') !~ '^[a-f0-9]{64}$' THEN RETURN false; END IF;
 UPDATE engine_v2_mike_github_route.operation SET terminal_digest=proof,terminal_at=clock_timestamp() WHERE slot=s AND digest=d AND claimed_at IS NOT NULL AND terminal_at IS NULL AND (kind NOT IN ('private-create','private-read') OR consumed_at IS NOT NULL);
 RETURN FOUND;
 EXCEPTION WHEN unique_violation THEN RETURN false;
END $$;
CREATE FUNCTION engine_v2_mike_github_route.settled(p text,g text,s int,d text,proof text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT EXISTS(SELECT 1 FROM engine_v2_mike_github_route.reservation r CROSS JOIN engine_v2_mike_github_route.operation o WHERE r.plan_digest=p AND r.grant_digest=g AND NOT r.revoked AND r.expires_at>statement_timestamp() AND o.slot=s AND o.digest=d AND o.claimed_at IS NOT NULL AND o.terminal_at IS NOT NULL AND o.terminal_digest=proof)
$$;
-- An atomic broker claim uses the already reserved slot, not another debit.
CREATE FUNCTION engine_v2_mike_github_route.claim_broker(p text,g text,s int,d text,j text,b text,l text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 PERFORM 1 FROM engine_v2_mike_github_route.reservation WHERE singleton AND plan_digest=p AND grant_digest=g AND NOT revoked AND expires_at>clock_timestamp() FOR UPDATE;
 IF NOT FOUND OR COALESCE(j,'') !~ '^[a-f0-9]{64}$' OR COALESCE(b,'') !~ '^[a-f0-9]{64}$' OR COALESCE(l,'') !~ '^[a-f0-9]{64}$' OR EXISTS(SELECT 1 FROM engine_v2_mike_github_route.operation WHERE slot<s AND terminal_at IS NULL) THEN RETURN false; END IF;
 UPDATE engine_v2_mike_github_route.operation SET claimed_at=clock_timestamp(),jti_digest=j,binding_digest=b,lease_digest=l WHERE slot=s AND digest=d AND claimed_at IS NULL AND kind IN ('private-create','private-read');
 RETURN FOUND;
 EXCEPTION WHEN unique_violation THEN RETURN false;
END $$;
CREATE FUNCTION engine_v2_mike_github_route.observe_broker(p text,g text,s int,d text,j text,b text,l text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 PERFORM 1 FROM engine_v2_mike_github_route.reservation WHERE singleton AND plan_digest=p AND grant_digest=g AND NOT revoked AND expires_at>clock_timestamp() FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE engine_v2_mike_github_route.operation SET observed_at=clock_timestamp() WHERE slot=s AND digest=d AND jti_digest=j AND binding_digest=b AND lease_digest=l AND claimed_at IS NOT NULL AND terminal_at IS NULL AND consumed_at IS NULL AND observed_at IS NULL;
 RETURN FOUND;
END $$;
CREATE FUNCTION engine_v2_mike_github_route.consume_broker(p text,g text,s int,d text,l text,b text,req text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 PERFORM 1 FROM engine_v2_mike_github_route.reservation WHERE singleton AND plan_digest=p AND grant_digest=g AND NOT revoked AND expires_at>clock_timestamp() FOR UPDATE;
 IF NOT FOUND OR COALESCE(req,'') !~ '^[a-f0-9]{64}$' THEN RETURN false; END IF;
 UPDATE engine_v2_mike_github_route.operation SET consumed_at=clock_timestamp(),request_digest=req WHERE slot=s AND digest=d AND lease_digest=l AND binding_digest=b AND claimed_at IS NOT NULL AND terminal_at IS NULL AND consumed_at IS NULL AND observed_at IS NOT NULL AND kind IN ('private-create','private-read');
 RETURN FOUND;
END $$;
REVOKE ALL ON SCHEMA engine_v2_mike_github_route FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA engine_v2_mike_github_route FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA engine_v2_mike_github_route FROM PUBLIC;
GRANT USAGE ON SCHEMA engine_v2_mike_github_route TO mike_route_claim,mike_route_observe,mike_route_mediator;
GRANT EXECUTE ON FUNCTION engine_v2_mike_github_route.claim(text,text,int,text) TO mike_route_claim;
GRANT EXECUTE ON FUNCTION engine_v2_mike_github_route.observe(text,text,int,text),engine_v2_mike_github_route.settle(text,text,int,text,text),engine_v2_mike_github_route.settled(text,text,int,text,text) TO mike_route_observe;
GRANT EXECUTE ON FUNCTION engine_v2_mike_github_route.claim_broker(text,text,int,text,text,text,text) TO mike_route_claim;
GRANT EXECUTE ON FUNCTION engine_v2_mike_github_route.observe_broker(text,text,int,text,text,text,text) TO mike_route_observe;
GRANT EXECUTE ON FUNCTION engine_v2_mike_github_route.consume_broker(text,text,int,text,text,text,text) TO mike_route_mediator;
RESET ROLE;
REVOKE SET OPTION FOR mike_route_owner FROM CURRENT_USER;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_auth_members m JOIN pg_roles r ON r.oid=m.roleid WHERE r.rolname IN ('mike_route_owner','mike_route_claim','mike_route_observe','mike_route_mediator') AND (m.member<>(SELECT oid FROM pg_roles WHERE rolname=current_user) OR m.set_option OR m.inherit_option)) THEN RAISE EXCEPTION 'unexpected route membership'; END IF;
END $$;
COMMIT;

