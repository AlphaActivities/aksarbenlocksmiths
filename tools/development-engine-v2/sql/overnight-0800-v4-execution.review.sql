-- Review-only, additive v4 ledger. An independently verified signer release is
-- registered by an administrator in a separate operation. This migration inserts no rows.
CREATE TABLE engine_v2.overnight_0800_v4_execution (
 approval_commit text PRIMARY KEY CHECK (approval_commit ~ '^[a-f0-9]{40}$'
  AND approval_commit <> 'bd0a41001e20133e9f1274b17ccbc6848ab29873'),
 grant_id text NOT NULL UNIQUE CHECK (grant_id = 'mike-overnight-0800-reissue-1'),
 manifest_digest text NOT NULL CHECK (manifest_digest = '78851cb53b64ae7093ffbac11a244028621caea358011f0b9e5f22992485e5b9'),
 enabled boolean NOT NULL DEFAULT false,
 revision bigint NOT NULL DEFAULT 0,
 updated_at timestamptz NOT NULL DEFAULT now(),
 candidate_commit text CHECK (candidate_commit ~ '^[a-f0-9]{40}$'),
 candidate_digest text CHECK (candidate_digest ~ '^[a-f0-9]{64}$'),
 browser_run_id bigint CHECK (browser_run_id > 0),
 lease uuid,
 receipt jsonb,
 CHECK ((revision=0 AND candidate_commit IS NULL AND candidate_digest IS NULL AND
  browser_run_id IS NULL AND lease IS NULL AND receipt IS NULL) OR
  (candidate_commit IS NOT NULL AND candidate_digest IS NOT NULL AND browser_run_id IS NOT NULL AND
   ((revision=1 AND lease IS NOT NULL AND receipt IS NULL AND enabled) OR
    (revision=2 AND lease IS NULL AND receipt IS NOT NULL AND enabled))))
);
ALTER TABLE engine_v2.overnight_0800_v4_execution ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON engine_v2.overnight_0800_v4_execution
 FROM PUBLIC,anon,authenticated,service_role,alpha_v2_standing_provisioner,alpha_v2_runner;

CREATE FUNCTION engine_v2.overnight_0800_v4_claim(
 p_approval text,p_manifest text,p_candidate text,p_digest text,p_browser_run bigint
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog' AS $$
DECLARE x engine_v2.overnight_0800_v4_execution%rowtype;
BEGIN
 IF NOT coalesce(p_candidate ~ '^[a-f0-9]{40}$' AND p_digest ~ '^[a-f0-9]{64}$'
  AND p_browser_run > 0,false)
  OR clock_timestamp() < '2026-12-09T02:00:00Z'::timestamptz
  OR clock_timestamp() >= '2026-12-09T18:00:00Z'::timestamptz
 THEN RAISE EXCEPTION 'V4 claim outside reviewed scope'; END IF;
 SELECT * INTO x FROM engine_v2.overnight_0800_v4_execution
  WHERE approval_commit=p_approval AND manifest_digest=p_manifest FOR UPDATE;
 IF NOT FOUND OR NOT x.enabled THEN RAISE EXCEPTION 'V4 claim is disabled'; END IF;
 -- The original authorization and checkpoint are never rewritten or activated.
 PERFORM 1 FROM engine_v2.overnight_checkpoints c WHERE c.batch_id='0800'
  AND c.enabled=false AND c.revision=0
  AND c.approval_commit='bd0a41001e20133e9f1274b17ccbc6848ab29873'
  AND c.manifest_digest='940b7695ffa0d1ce3bc83b451035c8a34292b92d38e8889683dbee7309c705d7'
  FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Original v3 checkpoint changed'; END IF;
 PERFORM 1 FROM engine_v2.overnight_tasks t WHERE t.batch_id='0800' AND t.task_position=1
  AND t.assignment_id='8018' AND t.status='queued' AND t.attempts=0 AND t.receipt IS NULL
  FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Original assignment state changed'; END IF;
 IF x.revision<>0 THEN RAISE EXCEPTION 'V4 assignment already claimed'; END IF;
 UPDATE engine_v2.overnight_0800_v4_execution SET revision=1,updated_at=now(),candidate_commit=p_candidate,
  candidate_digest=p_digest,browser_run_id=p_browser_run,lease=gen_random_uuid()
  WHERE approval_commit=x.approval_commit RETURNING * INTO x;
 RETURN jsonb_build_object('assignmentId','8018','revision',x.revision,'lease',x.lease);
END;
$$;

CREATE FUNCTION engine_v2.overnight_0800_v4_finish(
 p_approval text,p_manifest text,p_revision bigint,p_lease uuid,p_receipt jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog' AS $$
DECLARE x engine_v2.overnight_0800_v4_execution%rowtype;
BEGIN
 IF p_revision IS DISTINCT FROM 1 OR p_lease IS NULL OR
  clock_timestamp() < '2026-12-09T02:00:00Z'::timestamptz OR
  clock_timestamp() >= '2026-12-09T18:00:00Z'::timestamptz
 THEN RAISE EXCEPTION 'V4 completion outside reviewed scope'; END IF;
 SELECT * INTO x FROM engine_v2.overnight_0800_v4_execution
  WHERE approval_commit=p_approval AND manifest_digest=p_manifest FOR UPDATE;
 IF NOT FOUND OR NOT x.enabled OR x.revision<>p_revision OR x.lease IS DISTINCT FROM p_lease
 THEN RAISE EXCEPTION 'V4 completion has no active lease'; END IF;
 IF jsonb_typeof(p_receipt) IS DISTINCT FROM 'object' OR NOT coalesce(
  (SELECT count(*) FROM jsonb_object_keys(p_receipt))=11 AND
  p_receipt->'verified'='true'::jsonb AND p_receipt->>'assignmentId'='8018' AND
  p_receipt->>'approvalCommit'=x.approval_commit AND p_receipt->>'manifestDigest'=x.manifest_digest AND
  p_receipt->>'candidateSha'=x.candidate_commit AND p_receipt->>'digest'=x.candidate_digest AND
  p_receipt->'browserRunId'=to_jsonb(x.browser_run_id) AND
  p_receipt->>'stagingCommit' ~ '^[a-f0-9]{40}$' AND
  p_receipt->>'stagingCommit'<>'94ec26a7f0536afd42c9a94df73162225de783b5' AND
  p_receipt->>'stagingVersion' ~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' AND
  p_receipt->>'stagingVersion'<>'85c2897e-33e2-40ca-900c-b820b4cdaa9c' AND
  jsonb_typeof(p_receipt->'stagingRunId')='number' AND
  p_receipt->>'stagingRunId' ~ '^[1-9][0-9]{0,15}$' AND
  p_receipt->>'visualEvidenceDigest' ~ '^[a-f0-9]{64}$',false)
 THEN RAISE EXCEPTION 'V4 completion receipt rejected'; END IF;
 UPDATE engine_v2.overnight_0800_v4_execution SET revision=2,updated_at=now(),lease=NULL,receipt=p_receipt
  WHERE approval_commit=x.approval_commit;
 RETURN p_receipt;
END;
$$;

REVOKE ALL ON FUNCTION engine_v2.overnight_0800_v4_claim(text,text,text,text,bigint),
 engine_v2.overnight_0800_v4_finish(text,text,bigint,uuid,jsonb)
 FROM PUBLIC,anon,authenticated,service_role,alpha_v2_standing_provisioner;
GRANT EXECUTE ON FUNCTION engine_v2.overnight_0800_v4_claim(text,text,text,text,bigint),
 engine_v2.overnight_0800_v4_finish(text,text,bigint,uuid,jsonb) TO alpha_v2_runner;


CREATE FUNCTION engine_v2.overnight_0800_v4_registration()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog' AS $$
 SELECT jsonb_build_object('batchId','0800','manifestDigest',manifest_digest,
  'approvalCommit',approval_commit,'registrationVerified',true,'taskCount',1,
  'firstAssignmentId',8018,'sourceCommit','94ec26a7f0536afd42c9a94df73162225de783b5',
  'sourceRef','preview/cloudflare','allowedPaths',jsonb_build_array('src/admin/admin.css'),
  'verificationMethod','private-worker-service-assets-v1',
  'sourceWorkerVersion','85c2897e-33e2-40ca-900c-b820b4cdaa9c')
 FROM engine_v2.overnight_0800_v4_execution WHERE enabled;
$$;
REVOKE ALL ON FUNCTION engine_v2.overnight_0800_v4_registration()
 FROM PUBLIC,anon,authenticated,service_role,alpha_v2_standing_provisioner;
GRANT EXECUTE ON FUNCTION engine_v2.overnight_0800_v4_registration() TO alpha_v2_runner;
