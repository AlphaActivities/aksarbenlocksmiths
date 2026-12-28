-- Review-only, disposable localhost PG17. Read the existing real restricted
-- ledgers, not an invented success table. Never apply to Alpha Dev.
BEGIN;
DO $$ BEGIN
 IF current_setting('mike.real_ledger_disposable_fixture',true) IS DISTINCT FROM 'yes'
 OR current_database()<>'postgres' OR session_user<>'postgres' OR current_user<>'postgres'
 OR current_setting('server_version_num')::int/10000<>17
 OR to_regnamespace('engine_v2_mike_capacity') IS NULL
 OR to_regnamespace('engine_v2_mike_pilot_review') IS NULL
 OR to_regrole('mike_real_ledger_observer_fixture') IS NOT NULL
 THEN RAISE EXCEPTION 'disposable real ledger observation required'; END IF;
END $$;
CREATE ROLE mike_real_ledger_observer_fixture LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOREPLICATION CONNECTION LIMIT 1 PASSWORD 'disposable-ledger-observer-only';
ALTER ROLE mike_real_ledger_observer_fixture SET default_transaction_read_only=on;
-- The respective existing table owners expose only fixed, exact readbacks.
-- No persistent journal is needed for these two operations: the debit and
-- reservation rows are themselves the durable effect. Absence is unresolved.
SET LOCAL ROLE mike_pilot_owner_review;
CREATE FUNCTION engine_v2_mike_pilot_review.observe_fixture_debit(g text,m text,s integer,op text,expected bigint[])
RETURNS jsonb LANGUAGE sql STABLE STRICT SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT jsonb_build_object('grantDigest',p.grant_digest,'manifestDigest',p.manifest_digest,
 'slot',d.slot,'operationDigest',d.operation_digest,'budget',d.budget,
 'requestId',d.request_id,'outcome',d.outcome,'terminalDigest',d.terminal_digest)
 FROM engine_v2_mike_pilot_review.pilot p
 JOIN engine_v2_mike_pilot_review.debit d ON p.singleton
 JOIN engine_v2_mike_pilot_review.operation o ON o.slot=d.slot
 WHERE session_user='mike_real_ledger_observer_fixture'
 AND current_setting('transaction_read_only')='on'
 AND p.grant_digest=g AND p.manifest_digest=m AND d.slot=s
 AND d.operation_digest=op AND o.operation_digest=op
 AND d.request_id='mike-pilot-'||g||'-'||s AND d.budget=expected AND o.budget=expected
$$;
REVOKE ALL ON FUNCTION engine_v2_mike_pilot_review.observe_fixture_debit(text,text,integer,text,bigint[]) FROM PUBLIC;
GRANT USAGE ON SCHEMA engine_v2_mike_pilot_review TO mike_real_ledger_observer_fixture;
GRANT EXECUTE ON FUNCTION engine_v2_mike_pilot_review.observe_fixture_debit(text,text,integer,text,bigint[]) TO mike_real_ledger_observer_fixture;
RESET ROLE;
SET LOCAL ROLE mike_capacity_owner_review;
CREATE FUNCTION engine_v2_mike_capacity.observe_fixture_reservation(rid text,expected jsonb,bid text,expected_pin text)
RETURNS jsonb LANGUAGE sql STABLE STRICT SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT jsonb_build_object('requestId',r.id,'estimate',r.estimate,'batchId',r.batch_id,'pin',b.pin,
 'state',CASE WHEN r.settled_at IS NOT NULL THEN 'settled' WHEN r.terminal_digest IS NOT NULL THEN 'terminal' ELSE 'held' END,
 'terminalDigest',r.terminal_digest)
 FROM engine_v2_mike_capacity.reservation r JOIN engine_v2_mike_capacity.batch b ON b.id=r.batch_id
 WHERE session_user='mike_real_ledger_observer_fixture'
 AND current_setting('transaction_read_only')='on' AND r.id=rid
 AND r.estimate=expected AND r.batch_id=bid AND b.pin=expected_pin
$$;
REVOKE ALL ON FUNCTION engine_v2_mike_capacity.observe_fixture_reservation(text,jsonb,text,text) FROM PUBLIC;
GRANT USAGE ON SCHEMA engine_v2_mike_capacity TO mike_real_ledger_observer_fixture;
GRANT EXECUTE ON FUNCTION engine_v2_mike_capacity.observe_fixture_reservation(text,jsonb,text,text) TO mike_real_ledger_observer_fixture;
RESET ROLE;
COMMIT;
