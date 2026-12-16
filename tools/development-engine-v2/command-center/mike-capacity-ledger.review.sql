-- Review fixture only; no live grants or migration.
BEGIN;
CREATE SCHEMA IF NOT EXISTS engine_v2;
CREATE TABLE engine_v2.mike_capacity_snapshot (
 resource text PRIMARY KEY CHECK(resource IN ('databaseBytes','storageBytes','requests','workflowSteps','browserMs')),
 used bigint NOT NULL CHECK(used>=0),
 observed_at timestamptz NOT NULL
);
CREATE TABLE engine_v2.mike_capacity_reservation (
 request_id text PRIMARY KEY,
 estimate jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE engine_v2.mike_capacity_snapshot ENABLE ROW LEVEL SECURITY;
ALTER TABLE engine_v2.mike_capacity_reservation ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON engine_v2.mike_capacity_snapshot,engine_v2.mike_capacity_reservation FROM PUBLIC;
CREATE FUNCTION engine_v2.reserve_mike_capacity(p_id text,p_estimate jsonb) RETURNS boolean
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,engine_v2 AS $$
DECLARE k text; cap bigint; u bigint; t timestamptz; held numeric; wanted numeric; prior jsonb;
BEGIN
 IF current_setting('transaction_isolation') <> 'read committed' THEN RAISE EXCEPTION 'read committed required'; END IF;
 IF p_id IS NULL OR p_id !~ '^mike-[a-f0-9]{64}$' OR p_estimate IS NULL OR jsonb_typeof(p_estimate)<>'object' THEN RETURN false; END IF;
 IF (SELECT count(*) FROM jsonb_object_keys(p_estimate))<>5 THEN RETURN false; END IF;
 LOCK TABLE engine_v2.mike_capacity_snapshot IN SHARE MODE;
 LOCK TABLE engine_v2.mike_capacity_reservation IN SHARE ROW EXCLUSIVE MODE;
 SELECT estimate INTO prior FROM engine_v2.mike_capacity_reservation WHERE request_id=p_id;
 IF FOUND THEN RETURN false; END IF;
 FOR k,cap IN SELECT * FROM (VALUES ('databaseBytes',400000000::bigint),('storageBytes',800000000),('requests',80000),('workflowSteps',2400),('browserMs',480000)) AS v(resource,ceiling)
 LOOP
  IF jsonb_typeof(p_estimate->k) IS DISTINCT FROM 'number' OR (p_estimate->>k) !~ '^[0-9]{1,12}$' THEN RETURN false; END IF;
  wanted := (p_estimate->>k)::numeric;
  SELECT used,observed_at INTO u,t FROM engine_v2.mike_capacity_snapshot WHERE resource=k;
  IF NOT FOUND OR t>clock_timestamp() OR t<clock_timestamp()-interval '60 seconds' THEN RETURN false; END IF;
  SELECT coalesce(sum((estimate->>k)::numeric),0) INTO held FROM engine_v2.mike_capacity_reservation;
  IF u+held+wanted>cap THEN RETURN false; END IF;
 END LOOP;
 INSERT INTO engine_v2.mike_capacity_reservation(request_id,estimate) VALUES(p_id,p_estimate);
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION engine_v2.reserve_mike_capacity(text,jsonb) FROM PUBLIC;
COMMIT;
