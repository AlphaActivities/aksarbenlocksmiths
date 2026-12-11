-- Owner review decisions are inert, never grant execution or publish an assignment.
-- Private schema only. Preserve existing signed approvals, runner gates and staging isolation.
CREATE TABLE IF NOT EXISTS engine_v2.command_center_approval_reviews(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 owner_id uuid NOT NULL,
 draft_id uuid NOT NULL,
 decision text NOT NULL CHECK(decision IN ('needs_review','ready_for_independent_authorization','revision_requested')),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS alpha_v2_approval_owner_draft_idx
 ON engine_v2.command_center_approval_reviews(owner_id,draft_id,created_at DESC);
REVOKE ALL ON engine_v2.command_center_approval_reviews FROM PUBLIC,anon,authenticated;
REVOKE ALL ON SEQUENCE engine_v2.command_center_approval_reviews_id_seq FROM PUBLIC,anon,authenticated;
ALTER TABLE engine_v2.command_center_approval_reviews ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.alpha_v2_command_center_list_approval_reviews()
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path TO ''
AS $reviews$
 SELECT CASE WHEN (SELECT auth.uid()) IS NULL OR NOT EXISTS(
  SELECT 1 FROM engine_v2.command_center_owners o WHERE o.user_id=(SELECT auth.uid())
 ) THEN NULL ELSE jsonb_build_object('version',1,'reviews',coalesce((
 SELECT jsonb_agg(jsonb_build_object(
  'draftId',r.draft_id,'decision',r.decision,
  'createdAt',to_char(r.created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"')
 ) ORDER BY r.created_at DESC)
 FROM (SELECT draft_id,decision,created_at FROM engine_v2.command_center_approval_reviews
       WHERE owner_id=(SELECT auth.uid()) ORDER BY created_at DESC LIMIT 100) r
 ),'[]'::jsonb)) END
$reviews$;

CREATE OR REPLACE FUNCTION public.alpha_v2_command_center_record_approval_review(
 p_draft_id uuid,p_decision text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $record$
DECLARE current_owner uuid:=(SELECT auth.uid());
DECLARE stored_draft uuid;
BEGIN
 IF current_owner IS NULL OR NOT EXISTS(
  SELECT 1 FROM engine_v2.command_center_owners o WHERE o.user_id=current_owner
 ) THEN RETURN NULL; END IF;
 IF p_draft_id IS NULL OR p_decision NOT IN
 ('needs_review','ready_for_independent_authorization','revision_requested')
 THEN RAISE EXCEPTION 'Invalid owner review decision' USING errcode='22023'; END IF;
 SELECT d.id INTO stored_draft FROM engine_v2.command_center_assignment_drafts d
 WHERE d.id=p_draft_id AND d.owner_id=current_owner AND d.status='draft';
 IF stored_draft IS NULL THEN
  RAISE EXCEPTION 'Private draft not available for review' USING errcode='22023';
 END IF;
 IF (SELECT count(*) FROM engine_v2.command_center_approval_reviews WHERE owner_id=current_owner)>=1000
 THEN RAISE EXCEPTION 'Owner review history capacity reached' USING errcode='22023'; END IF;
 INSERT INTO engine_v2.command_center_approval_reviews(owner_id,draft_id,decision)
 VALUES(current_owner,stored_draft,p_decision);
 RETURN jsonb_build_object(
 'draftId',stored_draft,'decision',p_decision,'released',false,
 'executionAuthorized',false,'signature',null);
END
$record$;
REVOKE ALL ON FUNCTION public.alpha_v2_command_center_list_approval_reviews() FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.alpha_v2_command_center_record_approval_review(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.alpha_v2_command_center_list_approval_reviews() TO authenticated;
GRANT EXECUTE ON FUNCTION public.alpha_v2_command_center_record_approval_review(uuid,text) TO authenticated;

-- Owner inbox notification on future private drafts; never a push send.
CREATE OR REPLACE FUNCTION engine_v2.command_center_draft_review_notice()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog'
AS $draft_notice$
BEGIN
 IF NEW.status='draft' AND EXISTS(
  SELECT 1 FROM engine_v2.command_center_owners o WHERE o.user_id=NEW.owner_id
 ) THEN
  INSERT INTO engine_v2.command_center_notifications(owner_id,event_key,title,message)
  VALUES(
   NEW.owner_id,
   'alpha:draft:'||NEW.id::text||':approval',
   'Assignment approval required',
   'A private draft is awaiting your review. This notification does not authorize execution.'
  )
  ON CONFLICT(owner_id,event_key) DO NOTHING;
 END IF;
 RETURN NEW;
END
$draft_notice$;
REVOKE ALL ON FUNCTION engine_v2.command_center_draft_review_notice() FROM PUBLIC,anon,authenticated;
DO $install_draft_notice$
BEGIN
 IF NOT EXISTS(
  SELECT 1 FROM pg_catalog.pg_trigger
   WHERE tgrelid='engine_v2.command_center_assignment_drafts'::pg_catalog.regclass
     AND tgname='alpha_v2_draft_review_notification' AND NOT tgisinternal
 ) THEN
  CREATE TRIGGER alpha_v2_draft_review_notification
  AFTER INSERT ON engine_v2.command_center_assignment_drafts
  FOR EACH ROW EXECUTE FUNCTION engine_v2.command_center_draft_review_notice();
 END IF;
END
$install_draft_notice$;
