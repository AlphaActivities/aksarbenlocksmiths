-- Private owner verification of a test notification seen on the actual iPhone.
-- Provider acceptance is NOT the same as OS delivery or user observation.
-- No execution, broadcast, production contact or new push provider costs.
ALTER TABLE engine_v2.command_center_push_devices
 ADD COLUMN IF NOT EXISTS last_owner_observed_at timestamptz;

CREATE OR REPLACE FUNCTION public.alpha_v2_command_center_push_status()
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path TO ''
AS $status$
 SELECT CASE WHEN (SELECT auth.uid()) IS NULL OR NOT EXISTS(
  SELECT 1 FROM engine_v2.command_center_owners o WHERE o.user_id=(SELECT auth.uid())
 ) THEN NULL ELSE jsonb_build_object(
 'version',1,
 'registeredDevices',(SELECT count(*) FROM engine_v2.command_center_push_devices d WHERE d.owner_id=(SELECT auth.uid())),
 'lastTestAt',(SELECT to_char(max(d.last_test_at) AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"') FROM engine_v2.command_center_push_devices d WHERE d.owner_id=(SELECT auth.uid())),
 'lastProviderAcceptedAt',(SELECT to_char(max(d.last_delivery_at) AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"') FROM engine_v2.command_center_push_devices d WHERE d.owner_id=(SELECT auth.uid())),
 'lastOwnerObservedAt',(SELECT to_char(max(d.last_owner_observed_at) AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"') FROM engine_v2.command_center_push_devices d WHERE d.owner_id=(SELECT auth.uid()))
 ) END
$status$;

CREATE OR REPLACE FUNCTION public.alpha_v2_command_center_confirm_push_observed(p_endpoint text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $observed$
DECLARE owner_uid uuid := (SELECT auth.uid());
DECLARE observed_at timestamptz;
BEGIN
 IF owner_uid IS NULL OR NOT EXISTS(
  SELECT 1 FROM engine_v2.command_center_owners o WHERE o.user_id=owner_uid
 ) THEN RETURN NULL; END IF;
 IF p_endpoint IS NULL OR length(p_endpoint) < 30 OR length(p_endpoint) > 2048 THEN
  RAISE EXCEPTION 'Invalid device' USING errcode='22023';
 END IF;
 UPDATE engine_v2.command_center_push_devices d
 SET last_owner_observed_at=now()
 WHERE d.owner_id=owner_uid AND d.endpoint=p_endpoint
   AND d.last_test_at IS NOT NULL
   AND d.last_test_at >= now()-interval '60 minutes'
   AND d.last_delivery_at >= d.last_test_at
 RETURNING d.last_owner_observed_at INTO observed_at;
 IF observed_at IS NULL THEN
  RAISE EXCEPTION 'No recently accepted test exists on this device' USING errcode='22023';
 END IF;
 RETURN jsonb_build_object(
 'confirmed',true,'method','owner_manual_observation',
 'ownerObservedAt',to_char(observed_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"'));
END
$observed$;

REVOKE ALL ON FUNCTION public.alpha_v2_command_center_push_status() FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.alpha_v2_command_center_confirm_push_observed(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.alpha_v2_command_center_push_status() TO authenticated;
GRANT EXECUTE ON FUNCTION public.alpha_v2_command_center_confirm_push_observed(text) TO authenticated;
