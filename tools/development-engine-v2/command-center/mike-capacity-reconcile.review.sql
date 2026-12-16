-- Review only. No live grants. Caller must independently verify terminal execution
-- and provider observations that include all consumption through terminal time.
BEGIN;
ALTER TABLE engine_v2.mike_capacity_reservation ADD COLUMN settled_at timestamptz;
ALTER TABLE engine_v2.mike_capacity_reservation ADD COLUMN terminal_at timestamptz;
CREATE FUNCTION engine_v2.settle_mike_capacity(p_id text,p_terminal timestamptz)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,engine_v2 AS $$
DECLARE r engine_v2.mike_capacity_reservation%ROWTYPE;
BEGIN
 IF current_setting('transaction_isolation') <> 'read committed' THEN RAISE EXCEPTION 'read committed required'; END IF;
 IF p_terminal IS NULL OR p_terminal>clock_timestamp() THEN RETURN false; END IF;
 LOCK TABLE engine_v2.mike_capacity_snapshot IN SHARE MODE;
 LOCK TABLE engine_v2.mike_capacity_reservation IN SHARE ROW EXCLUSIVE MODE;
 SELECT * INTO r FROM engine_v2.mike_capacity_reservation WHERE request_id=p_id;
 IF NOT FOUND OR p_terminal<r.created_at THEN RETURN false; END IF;
 IF r.settled_at IS NOT NULL THEN RETURN r.terminal_at=p_terminal; END IF;
 IF (SELECT count(*) FROM engine_v2.mike_capacity_snapshot WHERE observed_at>=p_terminal AND observed_at<=clock_timestamp() AND observed_at>=clock_timestamp()-interval '60 seconds')<>5 THEN RETURN false; END IF;
 UPDATE engine_v2.mike_capacity_reservation SET settled_at=clock_timestamp(),terminal_at=p_terminal WHERE request_id=p_id;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION engine_v2.settle_mike_capacity(text,timestamptz) FROM PUBLIC;
-- Reservation admission must exclude settled rows from held totals, but retain
-- their identifiers permanently to reject replay. Until that change is tested,
-- settlement does not release capacity.
COMMIT;
