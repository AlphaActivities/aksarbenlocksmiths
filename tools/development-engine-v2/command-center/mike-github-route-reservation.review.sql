-- Disposable-only distinct route ledger candidate. No migration permission.
BEGIN;
DO $$ BEGIN
 IF current_setting('mike.github_route_disposable_fixture',true) IS DISTINCT FROM 'yes'
 OR current_database()<>'postgres' OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='postgres' AND rolsuper)
 OR EXISTS(SELECT 1 FROM pg_namespace WHERE nspname='engine_v2_mike_github_route_fixture')
 THEN RAISE EXCEPTION 'route fixture prerequisites not established'; END IF;
END $$;
CREATE ROLE mike_route_owner_fixture NOLOGIN NOINHERIT NOBYPASSRLS;
CREATE ROLE mike_route_claim_fixture NOLOGIN NOINHERIT NOBYPASSRLS;
CREATE ROLE mike_route_observe_fixture NOLOGIN NOINHERIT NOBYPASSRLS;
CREATE ROLE mike_route_mediator_fixture NOLOGIN NOINHERIT NOBYPASSRLS;
CREATE ROLE mike_route_mediator_login_fixture LOGIN INHERIT NOBYPASSRLS PASSWORD 'fixture' IN ROLE mike_route_mediator_fixture;
CREATE ROLE mike_route_claim_login_fixture LOGIN INHERIT NOBYPASSRLS PASSWORD 'fixture' IN ROLE mike_route_claim_fixture;
CREATE ROLE mike_route_observe_login_fixture LOGIN INHERIT NOBYPASSRLS PASSWORD 'fixture' IN ROLE mike_route_observe_fixture;
CREATE SCHEMA engine_v2_mike_github_route_fixture AUTHORIZATION mike_route_owner_fixture;
SET LOCAL ROLE mike_route_owner_fixture;
CREATE TABLE engine_v2_mike_github_route_fixture.reservation(
 singleton bool PRIMARY KEY DEFAULT true CHECK(singleton), plan_digest text UNIQUE NOT NULL CHECK(plan_digest ~ '^[a-f0-9]{64}$'),
 grant_digest text NOT NULL, expires_at timestamptz NOT NULL, revoked bool NOT NULL DEFAULT false);
CREATE TABLE engine_v2_mike_github_route_fixture.operation(
 slot int PRIMARY KEY CHECK(slot BETWEEN 1 AND 64), digest text UNIQUE NOT NULL CHECK(digest ~ '^[a-f0-9]{64}$'),
 kind text NOT NULL, budget bigint[] NOT NULL,
 claimed_at timestamptz, jti_digest text UNIQUE CHECK(jti_digest ~ '^[a-f0-9]{64}$'), binding_digest text CHECK(binding_digest ~ '^[a-f0-9]{64}$'), lease_digest text UNIQUE CHECK(lease_digest ~ '^[a-f0-9]{64}$'), observed_at timestamptz, consumed_at timestamptz, request_digest text CHECK(request_digest ~ '^[a-f0-9]{64}$'), terminal_digest text UNIQUE, terminal_at timestamptz,
 CHECK((terminal_at IS NULL AND terminal_digest IS NULL) OR (terminal_at IS NOT NULL AND terminal_digest ~ '^[a-f0-9]{64}$' AND claimed_at IS NOT NULL AND terminal_at>=claimed_at)));
ALTER TABLE engine_v2_mike_github_route_fixture.reservation ENABLE ROW LEVEL SECURITY;
ALTER TABLE engine_v2_mike_github_route_fixture.reservation FORCE ROW LEVEL SECURITY;
ALTER TABLE engine_v2_mike_github_route_fixture.operation ENABLE ROW LEVEL SECURITY;
ALTER TABLE engine_v2_mike_github_route_fixture.operation FORCE ROW LEVEL SECURITY;
CREATE POLICY owner_only ON engine_v2_mike_github_route_fixture.reservation TO mike_route_owner_fixture USING(true) WITH CHECK(true);
CREATE POLICY owner_only ON engine_v2_mike_github_route_fixture.operation TO mike_route_owner_fixture USING(true) WITH CHECK(true);
-- Plan provisioning is owner only and called just once by disposable test.
CREATE FUNCTION engine_v2_mike_github_route_fixture.reserve(canonical text, expected text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE p jsonb; o jsonb; b bigint[]; caps bigint[]:=ARRAY[5000000,5000000,100,0,0,10000000,0]; lim bigint[]; totals bigint[]:=ARRAY[0,0,0,0,0,0,0]; slot_index int:=0; i int;
BEGIN
 LOCK TABLE engine_v2_mike_github_route_fixture.reservation IN EXCLUSIVE MODE;
 IF EXISTS(SELECT 1 FROM engine_v2_mike_github_route_fixture.reservation) OR length(canonical)>100000 OR encode(sha256(convert_to(canonical,'UTF8')),'hex') IS DISTINCT FROM expected THEN RETURN false; END IF;
 p:=canonical::jsonb;
 IF p->>'mode' IS DISTINCT FROM 'disposable-route-review-only' OR p->>'assignment' IS DISTINCT FROM '8019' OR p->>'engine' IS DISTINCT FROM 'github-chromium' OR p->>'executionAuthorized' IS DISTINCT FROM 'false' OR p->>'additionalSpendCents' IS DISTINCT FROM '0' OR COALESCE(p->>'grantDigest','') !~ '^[a-f0-9]{64}$' THEN RETURN false; END IF;
 lim:=ARRAY(SELECT jsonb_array_elements_text(p->'limits')::bigint);
 IF cardinality(lim)<>7 OR jsonb_array_length(p->'ops') NOT BETWEEN 1 AND 64 THEN RETURN false; END IF;
 FOR o IN SELECT value FROM jsonb_array_elements(p->'ops') LOOP
  slot_index:=slot_index+1; b:=ARRAY(SELECT jsonb_array_elements_text(o->'budget')::bigint);
  IF cardinality(b)<>7 OR (o->>'slot')::int IS DISTINCT FROM slot_index OR COALESCE(o->>'digest','') !~ '^[a-f0-9]{64}$' OR COALESCE(o->>'kind','') NOT IN ('deployment-proof','service-identity','asset-read','capture-phase','private-create','private-read','staging-promotion','receipt-review') THEN RAISE EXCEPTION USING ERRCODE='P8019'; END IF;
  FOR i IN 1..7 LOOP
   IF b[i] IS NULL OR lim[i] IS NULL OR b[i]<0 OR lim[i]<0 OR lim[i]>caps[i] OR b[i]>lim[i]-totals[i] THEN RAISE EXCEPTION USING ERRCODE='P8019'; END IF;
   totals[i]:=totals[i]+b[i];
  END LOOP;
  INSERT INTO engine_v2_mike_github_route_fixture.operation(slot,digest,kind,budget) VALUES(slot_index,o->>'digest',o->>'kind',b);
 END LOOP;
 IF totals IS DISTINCT FROM ARRAY(SELECT jsonb_array_elements_text(p->'totals')::bigint) THEN RAISE EXCEPTION USING ERRCODE='P8019'; END IF;
 INSERT INTO engine_v2_mike_github_route_fixture.reservation(plan_digest,grant_digest,expires_at) VALUES(expected,p->>'grantDigest',clock_timestamp()+interval '5 minutes');
 RETURN true;
 EXCEPTION WHEN SQLSTATE 'P8019' OR data_exception OR unique_violation THEN RETURN false;
END $$;
CREATE FUNCTION engine_v2_mike_github_route_fixture.claim(p text,g text,s int,d text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 PERFORM 1 FROM engine_v2_mike_github_route_fixture.reservation WHERE singleton AND plan_digest=p AND grant_digest=g AND NOT revoked AND expires_at>clock_timestamp() FOR UPDATE;
 IF NOT FOUND OR EXISTS(SELECT 1 FROM engine_v2_mike_github_route_fixture.operation WHERE slot<s AND terminal_at IS NULL) THEN RETURN false; END IF;
 UPDATE engine_v2_mike_github_route_fixture.operation SET claimed_at=clock_timestamp() WHERE slot=s AND digest=d AND claimed_at IS NULL AND kind NOT IN ('private-create','private-read');
 RETURN FOUND;
END $$;
CREATE FUNCTION engine_v2_mike_github_route_fixture.observe(p text,g text,s int,d text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT EXISTS(SELECT 1 FROM engine_v2_mike_github_route_fixture.reservation r CROSS JOIN engine_v2_mike_github_route_fixture.operation o WHERE r.plan_digest=p AND r.grant_digest=g AND NOT r.revoked AND r.expires_at>statement_timestamp() AND o.slot=s AND o.digest=d AND o.claimed_at IS NOT NULL AND o.terminal_at IS NULL)
$$;
CREATE FUNCTION engine_v2_mike_github_route_fixture.settle(p text,g text,s int,d text,proof text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 PERFORM 1 FROM engine_v2_mike_github_route_fixture.reservation WHERE singleton AND plan_digest=p AND grant_digest=g AND NOT revoked AND expires_at>clock_timestamp() FOR UPDATE;
 IF NOT FOUND OR COALESCE(proof,'') !~ '^[a-f0-9]{64}$' THEN RETURN false; END IF;
 UPDATE engine_v2_mike_github_route_fixture.operation SET terminal_digest=proof,terminal_at=clock_timestamp() WHERE slot=s AND digest=d AND claimed_at IS NOT NULL AND terminal_at IS NULL AND (kind NOT IN ('private-create','private-read') OR consumed_at IS NOT NULL);
 RETURN FOUND;
 EXCEPTION WHEN unique_violation THEN RETURN false;
END $$;
CREATE FUNCTION engine_v2_mike_github_route_fixture.settled(p text,g text,s int,d text,proof text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT EXISTS(SELECT 1 FROM engine_v2_mike_github_route_fixture.reservation r CROSS JOIN engine_v2_mike_github_route_fixture.operation o WHERE r.plan_digest=p AND r.grant_digest=g AND NOT r.revoked AND r.expires_at>statement_timestamp() AND o.slot=s AND o.digest=d AND o.claimed_at IS NOT NULL AND o.terminal_at IS NOT NULL AND o.terminal_digest=proof)
$$;
-- An atomic broker claim uses the already reserved slot, not another debit.
CREATE FUNCTION engine_v2_mike_github_route_fixture.claim_broker(p text,g text,s int,d text,j text,b text,l text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 PERFORM 1 FROM engine_v2_mike_github_route_fixture.reservation WHERE singleton AND plan_digest=p AND grant_digest=g AND NOT revoked AND expires_at>clock_timestamp() FOR UPDATE;
 IF NOT FOUND OR COALESCE(j,'') !~ '^[a-f0-9]{64}$' OR COALESCE(b,'') !~ '^[a-f0-9]{64}$' OR COALESCE(l,'') !~ '^[a-f0-9]{64}$' OR EXISTS(SELECT 1 FROM engine_v2_mike_github_route_fixture.operation WHERE slot<s AND terminal_at IS NULL) THEN RETURN false; END IF;
 UPDATE engine_v2_mike_github_route_fixture.operation SET claimed_at=clock_timestamp(),jti_digest=j,binding_digest=b,lease_digest=l WHERE slot=s AND digest=d AND claimed_at IS NULL AND kind IN ('private-create','private-read');
 RETURN FOUND;
 EXCEPTION WHEN unique_violation THEN RETURN false;
END $$;
CREATE FUNCTION engine_v2_mike_github_route_fixture.observe_broker(p text,g text,s int,d text,j text,b text,l text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 PERFORM 1 FROM engine_v2_mike_github_route_fixture.reservation WHERE singleton AND plan_digest=p AND grant_digest=g AND NOT revoked AND expires_at>clock_timestamp() FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE engine_v2_mike_github_route_fixture.operation SET observed_at=clock_timestamp() WHERE slot=s AND digest=d AND jti_digest=j AND binding_digest=b AND lease_digest=l AND claimed_at IS NOT NULL AND terminal_at IS NULL AND consumed_at IS NULL AND observed_at IS NULL;
 RETURN FOUND;
END $$;
CREATE FUNCTION engine_v2_mike_github_route_fixture.consume_broker(p text,g text,s int,d text,l text,b text,req text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 PERFORM 1 FROM engine_v2_mike_github_route_fixture.reservation WHERE singleton AND plan_digest=p AND grant_digest=g AND NOT revoked AND expires_at>clock_timestamp() FOR UPDATE;
 IF NOT FOUND OR COALESCE(req,'') !~ '^[a-f0-9]{64}$' THEN RETURN false; END IF;
 UPDATE engine_v2_mike_github_route_fixture.operation SET consumed_at=clock_timestamp(),request_digest=req WHERE slot=s AND digest=d AND lease_digest=l AND binding_digest=b AND claimed_at IS NOT NULL AND terminal_at IS NULL AND consumed_at IS NULL AND observed_at IS NOT NULL AND kind IN ('private-create','private-read');
 RETURN FOUND;
END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA engine_v2_mike_github_route_fixture FROM PUBLIC;
GRANT USAGE ON SCHEMA engine_v2_mike_github_route_fixture TO mike_route_claim_fixture,mike_route_observe_fixture,mike_route_mediator_fixture;
GRANT EXECUTE ON FUNCTION engine_v2_mike_github_route_fixture.claim(text,text,int,text) TO mike_route_claim_fixture;
GRANT EXECUTE ON FUNCTION engine_v2_mike_github_route_fixture.observe(text,text,int,text),engine_v2_mike_github_route_fixture.settle(text,text,int,text,text),engine_v2_mike_github_route_fixture.settled(text,text,int,text,text) TO mike_route_observe_fixture;
GRANT EXECUTE ON FUNCTION engine_v2_mike_github_route_fixture.claim_broker(text,text,int,text,text,text,text) TO mike_route_claim_fixture;
GRANT EXECUTE ON FUNCTION engine_v2_mike_github_route_fixture.observe_broker(text,text,int,text,text,text,text) TO mike_route_observe_fixture;
GRANT EXECUTE ON FUNCTION engine_v2_mike_github_route_fixture.consume_broker(text,text,int,text,text,text,text) TO mike_route_mediator_fixture;
RESET ROLE;
COMMIT;

