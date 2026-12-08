-- Owner login repair: read-only progress view; retryable displayed as queued.
CREATE OR REPLACE VIEW engine_v2.command_center_private_progress AS
SELECT b.batch_id,b.manifest->>'client' AS client,jsonb_array_length(b.manifest->'tasks') AS total,
count(t.task_position) FILTER (WHERE t.status='verified')::integer AS verified,
count(t.task_position) FILTER (WHERE t.status='running')::integer AS running,
count(t.task_position) FILTER (WHERE t.status='queued')::integer AS queued,
count(t.task_position) FILTER (WHERE t.status='blocked')::integer AS blocked
FROM engine_v2.dynamic_batches b LEFT JOIN engine_v2.dynamic_tasks t ON t.batch_id=b.batch_id
WHERE b.manifest->>'client' IN ('mike','missy','juan','darcy') AND jsonb_typeof(b.manifest->'tasks')='array'
AND NOT EXISTS (SELECT 1 FROM engine_v2.overnight_checkpoints c WHERE c.batch_id=b.batch_id)
GROUP BY b.batch_id,b.manifest
UNION ALL
SELECT b.batch_id,b.manifest->>'client',jsonb_array_length(b.manifest->'tasks'),
count(t.task_position) FILTER (WHERE t.status='verified')::integer,
count(t.task_position) FILTER (WHERE t.status='running')::integer,
count(t.task_position) FILTER (WHERE t.status IN ('queued','retryable'))::integer,
count(t.task_position) FILTER (WHERE t.status='blocked')::integer
FROM engine_v2.dynamic_batches b JOIN engine_v2.overnight_checkpoints c ON c.batch_id=b.batch_id
LEFT JOIN engine_v2.overnight_tasks t ON t.batch_id=b.batch_id
WHERE b.manifest->>'client' IN ('mike','missy','juan','darcy') AND jsonb_typeof(b.manifest->'tasks')='array'
GROUP BY b.batch_id,b.manifest;