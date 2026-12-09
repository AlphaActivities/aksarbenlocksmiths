-- GitHub-verified source dates are workflow times, never invented assignment timestamps.
-- Source: exact successful GitHub Actions runs matched to existing immutable verified SHA receipts.
CREATE TABLE IF NOT EXISTS engine_v2.command_center_historical_workflows (
 batch_id text NOT NULL,
 task_position integer NOT NULL,
 github_run_id bigint NOT NULL,
 workflow_started_at timestamptz NOT NULL,
 workflow_reported_at timestamptz NOT NULL,
 github_head_sha text NOT NULL CHECK (github_head_sha ~ '^[a-f0-9]{40}$'),
 source text NOT NULL DEFAULT 'github_actions',
 PRIMARY KEY(batch_id,task_position,github_run_id),
 CONSTRAINT workflow_time_order CHECK(workflow_reported_at >= workflow_started_at)
);
REVOKE ALL ON TABLE engine_v2.command_center_historical_workflows FROM PUBLIC,anon,authenticated;
INSERT INTO engine_v2.command_center_historical_workflows
 (batch_id,task_position,github_run_id,workflow_started_at,workflow_reported_at,github_head_sha)
 VALUES
('002',1,47965483750,'2026-12-08T01:47:17Z'::timestamptz,'2026-12-08T01:48:14Z'::timestamptz,'5d0a2b0352af0ebd716356f749d2058c085452c1'),
('011',1,47460890074,'2026-12-05T01:22:16Z'::timestamptz,'2026-12-05T01:24:14Z'::timestamptz,'fd477f4eb5afcafaf7a56be57ca6c421dd92fc2d'),
('900',1,46555341550,'2026-12-01T01:41:29Z'::timestamptz,'2026-12-01T01:42:46Z'::timestamptz,'64a8b9766191717427cb233a582cc7de23146a45'),
('901',1,47146569875,'2026-12-03T16:06:14Z'::timestamptz,'2026-12-03T16:07:36Z'::timestamptz,'da2d95219baa12c04eb01c3cd32977909f05132f'),
('902',1,47462700147,'2026-12-05T01:39:07Z'::timestamptz,'2026-12-05T01:41:11Z'::timestamptz,'a833fce6512324d814e83da04493460744d2b37f'),
('903',1,47466394277,'2026-12-05T02:15:14Z'::timestamptz,'2026-12-05T02:17:14Z'::timestamptz,'6a257be2d87019b0a6bc56ef0d2375f860c7b565'),
('903',2,47466749543,'2026-12-05T02:18:40Z'::timestamptz,'2026-12-05T02:20:30Z'::timestamptz,'2e218cc576f52225fcbf448b42e635b6b9c21a42'),
('904',1,47483058814,'2026-12-05T05:17:26Z'::timestamptz,'2026-12-05T05:19:39Z'::timestamptz,'21bed63f6ce62bb6619af685423f0ec3a2ffea36'),
('905',1,47551715271,'2026-12-05T18:06:30Z'::timestamptz,'2026-12-05T18:08:20Z'::timestamptz,'2000c5ee1b0d19201e5e4b29eeb93d40a04de5d0'),
('906',1,47558885910,'2026-12-05T19:19:06Z'::timestamptz,'2026-12-05T19:20:46Z'::timestamptz,'300c3f52c98fc6194cafd447f1db173c48b4d7d2'),
('907',1,47596867157,'2026-12-06T02:10:51Z'::timestamptz,'2026-12-06T02:13:12Z'::timestamptz,'72a4ecb3642b523079e4c741adbbb973727f833f'),
('908',1,47597008482,'2026-12-06T02:12:24Z'::timestamptz,'2026-12-06T02:14:41Z'::timestamptz,'292e064b049e125868257c54a1aa09ffa6876600'),
('909',1,47605056238,'2026-12-06T03:48:01Z'::timestamptz,'2026-12-06T03:49:56Z'::timestamptz,'dd17b9910082ae8b2bbde5abdf21502d162904c3'),
('910',1,47609980366,'2026-12-06T04:48:15Z'::timestamptz,'2026-12-06T04:50:15Z'::timestamptz,'d3a8cf04755f286d17ab5ae6b48a560d34042fad'),
('914',1,47697057249,'2026-12-06T20:20:50Z'::timestamptz,'2026-12-06T20:22:47Z'::timestamptz,'5f805080069f150144d654fbf4f439b9ad82d4a5'),
('916',1,47747579246,'2026-12-07T04:12:13Z'::timestamptz,'2026-12-07T04:14:33Z'::timestamptz,'daa116c7ce664236315f37747f86cb30b5d6f4dd'),
('917',1,47752242559,'2026-12-07T04:52:14Z'::timestamptz,'2026-12-07T04:54:29Z'::timestamptz,'177169c1df590a64b96b46d8532419ec50c3a6c9')
ON CONFLICT(batch_id,task_position,github_run_id) DO NOTHING;
