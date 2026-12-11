-- Owner-only, idempotent inbox notification for verified autonomous assignment 8018.
-- Does not send Web Push or touch client production deployments. Existing owner and receipt guards are unchanged.
CREATE OR REPLACE FUNCTION engine_v2.command_center_v4_receipt_notice()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog'
AS $notice$
BEGIN
 IF NEW.revision=2
   AND pg_catalog.jsonb_typeof(NEW.receipt)='object'
   AND NEW.receipt->'verified'='true'::jsonb
   AND NEW.receipt->>'assignmentId'='8018'
   AND OLD.receipt IS DISTINCT FROM NEW.receipt
   AND NEW.receipt->>'visualEvidenceDigest' ~ '^[a-f0-9]{64}$'
 THEN
   INSERT INTO engine_v2.command_center_notifications(owner_id,event_key,title,message)
   SELECT owner.user_id,
    'alpha:v4:8018:verified',
    'Assignment 8018 verified',
    'Mike staging improvement is independently verified. Open Engineering Laboratory for the receipt and evidence.'
   FROM engine_v2.command_center_owners owner
   ON CONFLICT(owner_id,event_key) DO NOTHING;
 END IF;
 RETURN NEW;
END
$notice$;
REVOKE ALL ON FUNCTION engine_v2.command_center_v4_receipt_notice() FROM PUBLIC,anon,authenticated;

-- Installation is additive and refuses to duplicate an existing trigger.
DO $setup$
BEGIN
 IF NOT EXISTS(
  SELECT 1 FROM pg_catalog.pg_trigger
  WHERE tgrelid='engine_v2.overnight_0800_v4_execution'::pg_catalog.regclass
    AND tgname='alpha_v2_v4_completion_notice' AND NOT tgisinternal
 ) THEN
  CREATE TRIGGER alpha_v2_v4_completion_notice
  AFTER UPDATE OF receipt ON engine_v2.overnight_0800_v4_execution
  FOR EACH ROW EXECUTE FUNCTION engine_v2.command_center_v4_receipt_notice();
 END IF;
END
$setup$;

-- One-time retroactive inbox event for the already verified 8018 receipt.
-- No speculative completion; a real exact receipt and approved owner are required.
INSERT INTO engine_v2.command_center_notifications(owner_id,event_key,title,message)
SELECT owner.user_id,
 'alpha:v4:8018:verified',
 'Assignment 8018 verified',
 'Mike staging improvement is independently verified. Open Engineering Laboratory for the receipt and evidence.'
FROM engine_v2.command_center_owners owner
CROSS JOIN engine_v2.overnight_0800_v4_execution v
WHERE v.revision=2 AND pg_catalog.jsonb_typeof(v.receipt)='object'
 AND v.receipt->'verified'='true'::jsonb
 AND v.receipt->>'assignmentId'='8018'
 AND v.receipt->>'visualEvidenceDigest' ~ '^[a-f0-9]{64}$'
ON CONFLICT(owner_id,event_key) DO NOTHING;
