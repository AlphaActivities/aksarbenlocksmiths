-- Forensic diagnostic only. Preserve all validation and privileges.
-- Failure includes only Boolean field checks; no receipt contents, secrets or customer data.
CREATE OR REPLACE FUNCTION engine_v2.overnight_0800_v4_finish(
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
 THEN RAISE EXCEPTION 'V4 completion receipt rejected, checks: %',
 jsonb_build_object(
  'object',coalesce((jsonb_typeof(p_receipt)='object'),false),
  'keyCount11',coalesce((CASE WHEN jsonb_typeof(p_receipt)='object' THEN (SELECT count(*) FROM jsonb_object_keys(p_receipt))=11 ELSE false END),false),
  'verified',coalesce((p_receipt->'verified'='true'::jsonb),false),
  'assignmentId',coalesce((p_receipt->>'assignmentId'='8018'),false),
  'approvalCommit',coalesce((p_receipt->>'approvalCommit'=x.approval_commit),false),
  'manifestDigest',coalesce((p_receipt->>'manifestDigest'=x.manifest_digest),false),
  'candidateSha',coalesce((p_receipt->>'candidateSha'=x.candidate_commit),false),
  'digest',coalesce((p_receipt->>'digest'=x.candidate_digest),false),
  'browserRunId',coalesce((p_receipt->'browserRunId'=to_jsonb(x.browser_run_id)),false),
  'stagingCommitShape',coalesce((p_receipt->>'stagingCommit' ~ '^[a-f0-9]{40}
 UPDATE engine_v2.overnight_0800_v4_execution SET revision=2,updated_at=now(),lease=NULL,receipt=p_receipt
  WHERE approval_commit=x.approval_commit;
 RETURN p_receipt;
END;
$$;),false),
  'stagingCommitNew',coalesce((p_receipt->>'stagingCommit'<>'94ec26a7f0536afd42c9a94df73162225de783b5'),false),
  'stagingVersionShape',coalesce((p_receipt->>'stagingVersion' ~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}
 UPDATE engine_v2.overnight_0800_v4_execution SET revision=2,updated_at=now(),lease=NULL,receipt=p_receipt
  WHERE approval_commit=x.approval_commit;
 RETURN p_receipt;
END;
$$;),false),
  'stagingVersionNew',coalesce((p_receipt->>'stagingVersion'<>'85c2897e-33e2-40ca-900c-b820b4cdaa9c'),false),
  'stagingRunIdType',coalesce((jsonb_typeof(p_receipt->'stagingRunId')='number'),false),
  'stagingRunIdShape',coalesce((p_receipt->>'stagingRunId' ~ '^[1-9][0-9]{0,15}
 UPDATE engine_v2.overnight_0800_v4_execution SET revision=2,updated_at=now(),lease=NULL,receipt=p_receipt
  WHERE approval_commit=x.approval_commit;
 RETURN p_receipt;
END;
$$;),false),
  'visualEvidenceDigestShape',coalesce((p_receipt->>'visualEvidenceDigest' ~ '^[a-f0-9]{64}
 UPDATE engine_v2.overnight_0800_v4_execution SET revision=2,updated_at=now(),lease=NULL,receipt=p_receipt
  WHERE approval_commit=x.approval_commit;
 RETURN p_receipt;
END;
$$;),false)
 )::text; END IF;
 UPDATE engine_v2.overnight_0800_v4_execution SET revision=2,updated_at=now(),lease=NULL,receipt=p_receipt
  WHERE approval_commit=x.approval_commit;
 RETURN p_receipt;
END;
$$;
