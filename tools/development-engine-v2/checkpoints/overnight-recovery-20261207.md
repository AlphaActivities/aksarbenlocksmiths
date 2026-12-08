# Alpha V2 Overnight Engine, Recovery Checkpoint, 2026 12 07

Status: SAFETY HOLD. No production modification, Cloudflare deployment, schedules, signed grants, DB registration, or spending authorized by this checkpoint.

## Verified live sources
* Engine draft PR #16 in AlphaActivities/aksarbenlocksmiths: head review/alpha-v2-overnight-engine, commit f669445e94424d112566f74d169999bfd2da4ee2, target review/batch002-luxury-navigation, still draft.
* GitHub Actions run 47986182129: completed success, overnight-policy job completed success. Earlier PR description states 86/86 tests; this checkpoint independently confirms job success, not the exact count from logs.
* Signer draft PR #14 in AlphaActivities/alpha-v2-independent-signer, head 4bf3350aca213df21cf4656969b387c5069cc162, still draft and unmerged.
* Supabase Alpha Dev project zkmpjxqalntloinlaxmh ACTIVE_HEALTHY. Migrations include dormant checkpoint, dormant claims, null guards v2 and read-only status summary.
* engine_v2.overnight_checkpoints row count 0, engine_v2.overnight_tasks row count 0.
* engine_v2.overnight_checkpoints has a database CHECK constraint requiring enabled = false, zero-spend and no-production checks. No live overnight batch registered.
* Four restricted overnight routines exist: overnight_claim_expected, overnight_read_checkpoint, overnight_reconcile_lease, overnight_status_summary. Each reports execution privilege only for postgres and alpha_v2_runner, not anon/authenticated.
* Cloudflare Worker alpha-v2-trusted-runner latest observed deploy cb101cae-a2a3-41cd-832e-37fc27cc6844 (100%), with no Cron schedule. alpha-v2-command-center latest observed version 307635f6-949d-4a87-a4d2-2300914af316 (100%), with no Cron schedule.
* Netlify aksarbenlocksmiths still has published deploy ready; older preview deployments are ready. No Netlify modification made.

## Strict remaining gates
1. Review and approve actual v3 grant through existing protected environment, preserving signer key, expiry, revocation and branch/source allowlists.
2. Provision trusted, restricted DB and Workflow adapters with exact signed grant, signer receipt, and independent execution receipt. Do not bypass database hard disabled check.
3. Verify owner authentication for mobile Command Center status and actions separately.
4. Prove tiny live staging only pilot under authorized scope and independent browser evidence.
5. Only then validate progressively larger sequential batches; synthetic 300 task checks do not demonstrate unattended capacity.

## Recovery discipline
Do not merge PR #16 into client production or PR #14 into signer main without protected review. Preserve Batch 002 and verified receipts. Do not turn on schedule, issue grant, or loosen SQL enabled=false based on this report. Additional spend $0. The next run must re-read GitHub HEADs and database functions first.

## Provenance and scope
Checkpoint assembled from connector read-only inspection on December 7, 2026 America/Los_Angeles. No user or customer secrets included.

## December 7 Trench 3 continuation, verified engineering

Review code fixed the protected overnight tick mismatch: runOvernightTick now requires an exact text batchId and passes that identity to loadCheckpoint(batchId). It rejects legacy 002, malformed or numeric identifiers, and a durable checkpoint whose batch identity differs. This matches the actual engine_v2.overnight_read_checkpoint(p_batch text) PostgreSQL contract.

New owner-gated, read-only overnight-pilot-readiness.mjs and tests assess exact signed registration, a current nonrevoked independent grant, aligned database checkpoint, and protected runner/owner controls. Even full success returns canLaunch=false; this inspection never signs, launches, registers, schedules, deploys or claims.

GitHub engineering CI run 47987582511, commit f92cb81311df1b65beb2bcded502255c24876a31, passed 96 of 96 automated tests with zero failures. An earlier intermediate run 47987262040 failed when a numeric batchId was coerced to text; validation was corrected, rerun 47987327239 passed 88/88, and the expanded readiness suite was added and confirmed in the final 96/96 run. Intermediate errors are recorded rather than concealed.

Live Alpha Dev verification: project ACTIVE_HEALTHY, engine_v2.overnight_checkpoints=0 rows, overnight_tasks=0 rows, enabled checkpoints=0, enabled=false table constraint present, RLS enabled on both tables. All four overnight functions have EXECUTE granted for alpha_v2_runner, with anon, authenticated and service_role unable to execute. Owner registry contains one record, overnight_status_summary('0800') yields zero rows. This verifies DB restrictions, not live execution readiness.

Cloudflare trusted runner and private Command Center remained deployed, with no schedules found on either. Netlify published site remains ready. No live runtime modifications made.

Signing PR14 still remains a protected draft. No v3 signed grant, new independent authorization approval, permitted private provisioner wiring, live overnight registration, Cloudflare workflow start or new unattended pilot was performed. Do not relax the enabled=false constraint or skip protected owner approval. Additional spending authorization remains $0. Independent verified browser acceptance and progressive live batch capacity are still blocked.

The code workflow can now request the precise permitted database batch. Next is a separately reviewed protected v3 grant and exact time bound registration, then private runtime binding, owner auth acceptance and a one assignment staged pilot. Retest before any activation.

## December 7 protected pilot window hardening

Verified current live state before write: engineering PR16 remained draft at commit 272c9b98178fe7b3907b5f2a736c958fb29868a2. Independent signer PR14 remained draft at commit 4bf3350aca213df21cf4656969b387c5069cc162. Alpha Dev overnight_checkpoints=0, overnight_tasks=0, enabled=0. Both private Cloudflare workers retain zero cron triggers. Netlify public production deploy remains unchanged and ready.

In private review source only, the owner-gated read-only pilot readiness contract now requires the signer grant's explicit valid time window covering the trusted current instant, maximum 16 hours, and an expiration extending through the end of the window. Expired, future, malformed, and oversized windows fail closed before any checkpoint or private runner access. This neither signs, registers, activates, schedules nor deploys.

GitHub run 47987820965 completed successfully on engineering commit 44eeade444fe24462d54f6dc0a53876240037c1c, 97/97 test cases passed, zero failures.

Remaining protected blockers are unchanged: v3 signer approval and publication through existing protected environment, exact registration and checkpoint state, trusted private Worker wiring, owner authenticated mobile controls, independent browser evidence, and a separately authorized single assignment staged pilot. Do not bypass enabled=false, touch production, or claim live unattended automation. Additional spend $0.

## December 7, protected runner checkpoint adapter repair

GitHub engineering PR16 remains an isolated draft. The new, exact batch ID reader contract had a second shape mismatch: makeRegisteredCheckpointPorts.loadCheckpoint('0800') returned {checkpoint,registration} but runOvernightTick consumes a checkpoint object directly. Corrected the trusted read adapter to return the validated checkpoint itself, without leaking the independent registration into the execution payload. Invalid and legacy batches are still rejected before any read.

GitHub workflow run 47988240898 passed 98 of 98 tests for string batch identity scope. GitHub workflow run 47988332885 passed 99 of 99 tests after the output shape correction. Both completed successfully, no failures. Source and tests committed to isolated branch only.

Live Supabase Alpha Dev remains with 0 overnight checkpoints, 0 overnight tasks and 0 enabled rows. Cloudflare trusted runner and Command Center both retain 0 cron triggers; deployment versions unchanged. Netlify production deployment ready and unchanged. Signer draft PR14 remains unmerged, so no protected grant or actual pilot launch occurred.

Still required: independently authorized v3 signing and protected approval; source and timestamp bounded registration; private runner contract wiring in a nonproduction environment; owner authentication and iPhone readiness view; a one-assignment staging pilot with durable independently verified receipts; then staged scaling. Preserve signer key and environment, original Batch 002, zero spending, and no production modifications. Do not elevate synthetic 300 assignment simulations to live execution claims.

## December 7, 2026 additional signed window output verification

Owner requested recap of all 22 historical progress bars and further continuation. Historical engineering estimates remain as recorded, rather than inventing percentages. Overnight objective milestone 76 percent retained. Do not conflate 99 passing unit tests with live 99 percent completion.

Live inspections in this session: engineering PR16 draft and unmerged at 54d254bd20afe3531f95fc55a7cbdaa35e32124c, independent signer PR14 draft and unmerged at 4bf3350aca213df21cf4656969b387c5069cc162. Supabase Alpha Dev engine_v2.overnight_checkpoints=0, overnight_tasks=0, enabled=0. Cloudflare private runner at cb101cae-a2a3-41cd-832e-37fc27cc6844, Command Center at 307635f6-949d-4a87-a4d2-2300914af316, both have no cron schedules. Netlify aksarbenlocksmiths current production deploy 6b00e538bb927938de80a8ce is ready and unchanged.

A real intermodule contract mismatch was identified: the read only overnight-pilot-readiness code requires grant.windowStart and grant.windowEnd; the independent overnight-v3-verifier originally omitted those independently validated signed window fields from the authorized return object. Updated verifier return to expose exact validated numeric start and end, and asserted both in the existing ephemeral signing tests. No signature key, grant, live runtime, DB authorization, Cloudflare schedules, production or Netlify settings changed.

GitHub Actions policy review run 47988705621 passed 99 of 99 isolated tests, zero failures, after review branch code updates through commit dab854ca99319188f5c1090740d7718f1e624a0b.

Still blocked: protected v3 signer approval and actual signed publication, registered batch and enabled durable checkpoint under independent approval, secure runtime wiring, owner auth mobile acceptance, one assignment live staging pilot with durable independent receipts, then evidence based scaling to 300. No new spend authorized. Existing keys, signing environment, historical Batch 002, and production must remain intact.

## December 7, owner status identity hardening and live service readback

GitHub engineering PR16 remained draft, head 4e1c282235e44b5b3bf5f2d08885369571d67b86 at start of review, signer PR14 remained draft at 4bf3350aca213df21cf4656969b387c5069cc162. A critical Supabase security issues check completed with zero critical issues reported, without claiming a broader security audit. Alpha Dev overnight_checkpoints=0, overnight_tasks=0, enabled=0.

Cloudflare runner version cb101cae-a2a3-41cd-832e-37fc27cc6844 and Command Center version 307635f6-949d-4a87-a4d2-2300914af316 are unchanged and both have zero cron schedules. Netlify published deploy 6b00e538bb927938de80a8ce remains ready and unchanged.

The owner status boundary previously accepted numeric IDs via regex coercion. It now requires a string before authentication or SQL reads, matching the other batch identity guards. Regression tests cover numeric, null, undefined and object batch IDs without authentication or read access.

Isolated GitHub Actions run 47988891588 on 98192b66836b8c5c8c0a36c101afb633ffcfff25 passed 100/100 tests, zero failures. No live runtime, production, signing environment or database DDL changes.

Still blocked on protected signing review, genuine runtime wiring, authenticated iPhone Command Center integration, authorized single assignment staged execution and independent durable receipts. Overnight completion estimate remains inherited 76 percent, not verified unattended operation. Additional spending limit $0. Preserve Batch 002, signer key and protected environment.

## December 7 private dispatch signed window gate

At start, engineering PR16 draft head 4a878ea5dc73c77defed920f5d3397d29ac9f8b6, independent signer PR14 draft head 4bf3350aca213df21cf4656969b387c5069cc162. Live Supabase Alpha Dev overnight checkpoints 0, tasks 0, enabled 0. Cloudflare alpha-v2-trusted-runner version cb101cae-a2a3-41cd-832e-37fc27cc6844 and alpha-v2-command-center version 307635f6-949d-4a87-a4d2-2300914af316 both have 0 cron schedules. Netlify site published deploy 6b00e538bb927938de80a8ce ready and unchanged.

The protected dispatch coordinator previously only checked the grant expiresAt. The separately verified signer v3 readback already has explicit windowStart and windowEnd. The dispatch coordinator now requires numeric bounded grant window, active at dispatch instant, under sixteen hours, and not extending past grant expiration. The signed grant must be present and valid before Cloudflare find/create operations. Added tests for future, past, oversized, absent, and expiration-exceeding windows. The implementation is isolated to GitHub review, not deployed.

GitHub run 47989377598 on commit c7be259b7bdcbf2d32dffd9badfe814f909c07db completed successfully with 101/101 tests passed, zero failures. No protected signing key or environment changes, no independent grant, no approved batch registration, no live client release, no production modification, no additional spend.

Next approved development work: verify isolated signer v3 policy and workflow, implement complete private Cloudflare/Supabase port integration without bypassing the disabled checkpoint, add owner authenticated read-only mobile status, and obtain independently approved one assignment staging acceptance before attempting 300 sequential tasks. Carry forward historical overnight milestone estimate 76 percent until live evidence warrants revision.

## December 7, focus Mike autonomous integration from estimated 93 percent toward verified live operation

The user explicitly prioritized bringing Mike's autonomous bot online, while preserving existing security gates, signing key and protected environment, production isolation, existing Batch 002, and zero additional spending.

Verified initial state: GitHub engineering PR16 draft at 0b33054e394286d0fa0a44652326ea965446ad9d; independent signing PR14 draft at 4bf3350aca213df21cf4656969b387c5069cc162; Supabase Alpha Dev overnight checkpoints 0, tasks 0, enabled checkpoints 0; Cloudflare trusted runner deployment cb101cae-a2a3-41cd-832e-37fc27cc6844 with zero cron schedules; Command Center deployment 307635f6-949d-4a87-a4d2-2300914af316 with zero cron schedules; Netlify deployment 6b00e538bb927938de80a8ce ready, unchanged.

Implementation: overnight execution window now requires exact independently verified signed start and end, equal to checkpoint window, within 16 hours and grant expiry. Updated existing tick and owner view fixtures to comply. GitHub run 47989756375 passed 102/102 tests after resolving a fixture with an expiration before the signed window ended. Protected dispatch coordinator now requires injected trusted readClock instead of Date.now and validates the approved window using that clock; GitHub run 47989836286 passed 104/104.

Independent signer PR14 isolated policy review GitHub run 47985134003 independently passed 25/25 tests. Reviewed signer validator and manual protected signing workflow: protected human environment alpha-v2-signing, pinned Ed25519 key fingerprint, exact main request policy, no scheduled signing or direct push to main, separate publication PR. Advanced PR14 from draft to ready for independent review, without merging, signing or changing keys. The signer main branch has no policies/overnight/0800.request.json; no approved request is available and no grant can be claimed. No signing workflow was run.

Infrastructure readback: trusted runner Worker has an existing ALPHA_V2_QUEUE Hyperdrive binding and secrets for its current established execution use. The Command Center Worker settings show no bindings. The existing Worker has a standing preview public key, not a confirmed activated v3 overnight signer integration. Supabase four restricted overnight functions are SECURITY DEFINER and permitted to alpha_v2_runner only, not anon, authenticated or service_role. Verified through read only pg_catalog SQL. Hyperdrive presence alone does not demonstrate the runtime is using the restricted alpha_v2_runner role; this remains to be tested with authenticated runtime proof.

Created tools/development-engine-v2/overnight-verified-integration.test.mjs using ephemeral Ed25519 signing keys and in memory data. Exercises real verifyOvernightV3Grant, makeRegisteredCheckpointPorts and runOvernightTick together, verifies one synthetic claim, revocation denial, checkpoint digest tampering denial, and Batch002 refusal. Added it to overnight review GitHub CI. GitHub run 47990083469 succeeded, 108/108 tests, 0 failures at commit 14c14d5569e993410db4beb01fac3241ecd81eb1. Only isolated engineering branch writes, no actual credentials or client changes.

Remaining hard blockers for Mike autonomous integration 100%: obtain independent human review and approval and merge PR14 under protected policy, create an exact authorized request scoped to a known staging assignment, secure v3 grant and immutable Supabase registration, establish authenticated role and fresh durable receipt proof in private Cloudflare runner, verify deployment and owner mobile status, execute one actual staging assignment end to end with independent browser acceptance and durable evidence. Do not represent simulated 300 task tests or 108 green unit/integration tests as real unattended operation. Preserve the inherited 93 percent estimate until live evidence demonstrates actual completion, and the separately tracked overnight milestone at 76 percent.

## December 7, production isolated runner boundary continuation

Owner again requested autonomous bot activation toward Mike's 100 percent criterion. Live verification performed across all four services. Independent signer PR14 is ready for review but not merged and has zero recorded human reviews. Engineering PR16 remains draft. Supabase Alpha Dev has zero enabled overnight checkpoints, zero total overnight checkpoints, and zero overnight tasks. Supabase security, performance and health checks completed with no critical issues reported. Existing four overnight database functions remain restricted to alpha_v2_runner as previously verified.

Cloudflare trusted runner remains version cb101cae-a2a3-41cd-832e-37fc27cc6844, with zero cron schedules and an existing ALPHA_V2_QUEUE Hyperdrive binding plus current GitHub and AI bindings. Command Center remains version 307635f6-949d-4a87-a4d2-2300914af316, zero cron schedules and zero Worker settings bindings. No new v3 grant deployment was observed. Netlify Aksarben published deployment 6b00e538bb927938de80a8ce remains ready and unchanged.

Improved the protected Postgres adapter tools/development-engine-v2/trusted-runtime/overnight-claim-postgres.mjs. loadCheckpoint, claimExpected, reconcileLease now refuse numeric or object batch identities before opening the SQL connection. claimExpected additionally requires the assignmentId to be a string prior to integer coercion. The ALPHA_V2_QUEUE connection string must be a nonblank string. Added one regression test ensuring numeric/null/object identities reject with no connection or database function calls. GitHub Actions run 47990325124 completed success with 109/109 tests, zero failures at commit 3d15d8949dddda49966a4c1205d0b8e6ea2363e9.

The prior synthetic combined signer/checkpoint/claim integration 108/108 green was not a live activation. Remaining true launch blockers: independent signer review and main merge under human approval, exact reviewed request and v3 signing, authorized immutable database registration and enabled checkpoint through protected process, verified restricted DB role from private Worker, wired runtime and iPhone controls, one real staging assignment and independently verified acceptance/evidence. Continue preserving signer key, protected environment, historical Batch 002, existing live production, and zero additional spending. Do not declare 100 percent or activate unsigned work.

## December 7, checkpoint integrity and SQL integration review

User requested continuation toward Mike autonomous integration 100 percent. Preserved deployment, signer key, protected environment, original Batch 002 and additional spending limit $0.

Verified live readback: engineering PR16 remained draft, signer PR14 ready for review but not merged with zero submitted reviewer approvals. Cloudflare trusted runner version cb101cae-a2a3-41cd-832e-37fc27cc6844 and Command Center version 307635f6-949d-4a87-a4d2-2300914af316 are unchanged with zero schedules, existing runner ALPHA_V2_QUEUE Hyperdrive binding is present. Supabase Alpha Dev overnight checkpoints=0, overnight tasks=0, enabled=0. Netlify production deploy 6b00e538bb927938de80a8ce ready and untouched.

Corrected protected checkpoint guard so that it requires an exact checkpoint.approvalCommit matching the independently registered approvalCommit and a nonnegative safe integer checkpoint.revision, in addition to existing digest, task count and disabled production scope. Updated checkpoint guard fixtures and synthetic end to end integration fixture. GitHub isolated review run 47990619186 passed 109 of 109 tests, zero failures on commit 49626f67fb3cb5629c69e07c2c5bec5d332f8149.

Confirmed with read only pg_catalog SQL the real Supabase CHECK constraint overnight_checkpoints_enabled_check = CHECK (enabled = false). This is a hard authorization lock; no valid checkpoint can be enabled with the current database schema. Do not silently drop or bypass it. A separately reviewed migration and protected approval workflow are required for actual activation. No database writes or migrations performed.

Submitted a human approval checklist as comment 7506510571 to independent signer PR14, covering exact signer scope and policy, protected environment, prohibition on production and client writes, no extra spending, and explicit restriction against activating without signed grant and controlled database transition. The comment does not constitute human review, approval, signature, merge or authority to launch.

Expanded synthetic end to end integration to use the real makeOvernightClaimPorts adapter and SQL template interface with a fake in memory Postgres client, plus an explicit disabled adapter test proving no SQL connection is attempted. Synthetic signing uses an ephemeral Ed25519 key, not protected signing credentials; no live credential, workflow execution or staging deployment. GitHub review run 47990746867 passed 111/111 tests, zero failures on commit bbe0c5bb74fb8f3e77586a2bacf069841b8cd826.

Remaining to reach proven Mike bot 100 percent: independent human review and authorization of PR14, protected exact request and signed grant, separately reviewed activation migration for hard database lock, confirmation that live private Cloudflare Hyperdrive authenticates as restricted alpha_v2_runner, verified registration/activation of exactly one staging assignment, private runner actual deployment, authenticated iPhone status and verifiable end to end staging receipt/browser acceptance. Hold 93 percent historical estimate; tests are not equivalent to 100 percent real autonomous operation.

## December 7, safe owner status projection and verified four service inspection

User requested continuation to get Mike autonomous bot from an estimated 93 percent to real independently verifiable live execution. No bypasses of human signer review, database lock, owner authentication, production isolation or spending cap.

Read only live check: GitHub signer PR14 open ready for review, no independent review submissions and not merged, head 4bf3350aca213df21cf4656969b387c5069cc162. Engineering PR16 remains draft at b79c2fa23e9bc47a72e0f31d6320c319683f20e6 before this code update. Supabase Alpha Dev overnight checkpoints 0, tasks 0, enabled 0. Cloudflare trusted runner version cb101cae-a2a3-41cd-832e-37fc27cc6844, and Command Center version 307635f6-949d-4a87-a4d2-2300914af316 both have zero cron schedules. The runner retains Hyperdrive ALPHA_V2_QUEUE and current secrets, Command Center has no settings bindings. Netlify published deploy 6b00e538bb927938de80a8ce is ready and unchanged.

Improved read only owner status projection in tools/development-engine-v2/trusted-runtime/overnight-owner-status.mjs to fail closed on a registered aggregate with zero total tasks and when the aggregate claims disabled but running tasks >0. These conditions signal impossible or untrusted state rather than valid operational evidence. Updated existing negative test cases to reject empty aggregate and inconsistent disabled running aggregate. GitHub Actions run 47990995008 passed 111/111 tests, zero failures at commit 8bed9fcd91a19a16d03cbb52d98baf740e55caf8. This does not deploy the code to the iPhone Command Center.

Outstanding blockers unchanged: independent human approval/merge of signer policy PR14, reviewed main v3 request and protected signature, protected Supabase activation migration for the current CHECK enabled=false hard lock and verified role authentication, private Cloudflare runtime wiring, one authorized staging assignment independently validated in browser plus durable receipt. Existing signer keys, Batch002, production and $0 spending authorization remain intact. Do not claim Mike 100 percent, push to main, or activate unsigned tasks.

## December 7, owner authenticated Command Center private SQL path completed for review

User again authorized completing the next staged work toward Mike autonomous integration, while requiring protected independent signer review, existing SQL dormant activation, no production changes, no spending and preservation of protected signing key and Batch 002.

Read only initial four service inspections: GitHub signer PR14 ready for review but unmerged, zero independent reviewer approvals, head 4bf3350aca213df21cf4656969b387c5069cc162. Engineering PR16 draft head 633e0cb91959b43394e358e2f4d34e5aa7ded23d before these changes. Supabase Alpha Dev overnight_checkpoints=0, overnight_tasks=0, enabled=0, with existing CHECK enabled=false previously verified. Cloudflare trusted runner deployment cb101cae-a2a3-41cd-832e-37fc27cc6844 and Command Center deployment 307635f6-949d-4a87-a4d2-2300914af316 both have zero cron schedules, no deployment changes. Netlify published deploy 6b00e538bb927938de80a8ce ready and unchanged.

Fixed a concrete SQL interoperability mismatch. PostgreSQL bigint revision may be delivered by its adapter as a decimal string, while readOvernightOwnerStatus strictly requires a safe integer. The protected overnight-status-postgres adapter now safely converts nonnegative decimal revision strings only when exactly representable as JS safe integers. It preserves unsafe, malformed and negative revisions for fail-closed owner projection rejection; no rounding. Added Postgres adapter regression coverage.

Added tools/development-engine-v2/trusted-runtime/overnight-owner-status-runtime.mjs. This private factory requires a trusted server-side requireOwner function and composes makeOvernightStatusPostgres with readOvernightOwnerStatus, enforcing owner authentication ahead of SQL. It has no public endpoint, no signer, no execution or deployment capability. Added six integration tests for authenticated aggregate, failed auth no connection, rejected invalid batch pre-auth, empty registration, unsafe bigints or disabled running status, absent binding/verifier. Updated isolated review CI workflow for new paths and test command, corrected an initial path-list-only test mismatch. Final GitHub Actions run 47991372934 on commit b8cd5c6b6ffc8997f496590295e707f9b0786aff completed successfully with 118/118 tests, 0 failures.

This code is only on GitHub review branch, not deployed or wired into the existing live Command Center Worker. The live Worker has no status database binding. The independent signer review/approval and v3 request are still absent, Supabase enabled=false hard lock remains, and actual staging assignment/browser receipt not proven. Do not call Mike 100 percent or enable the bot without the protected approvals, restricted role proof, and end to end evidence. Inherited estimate Mike 93 percent remains unchanged pending live proof.

## December 7, pilot readiness binds signed window to durable checkpoint

User requested a persistent Mike autonomous bot 93 percent status bar in every future response. This figure remains an inherited engineering estimate rather than measured production activation.

Verified initial services: engineering PR16 draft head a58f0cd868a0994b43ad8685d49b13ce8430bedb, signer PR14 ready for review but no independent reviewer submissions and not merged. Supabase Alpha Dev overnight checkpoints 0, tasks 0, enabled 0; standing hard CHECK enabled=false persists. Netlify published deploy 6b00e538bb927938de80a8ce ready and unchanged. Cloudflare private trusted runner version cb101cae-a2a3-41cd-832e-37fc27cc6844 and owner Command Center version 307635f6-949d-4a87-a4d2-2300914af316; zero cron schedules and no activation changes, trusted runner Hyperdrive binding present.

Audited private read only overnight-pilot-readiness.mjs and discovered that unlike the tick controller and protected dispatcher, pilot preflight did not check equality of the registered durable checkpoint's exact approved execution window and the independent Ed25519 grant window. Implemented strict finite checkpoint.windowStart, checkpoint.windowEnd and exact equality with verified grant.windowStart/end before inspecting runtime. Added negative tests for missing, shifted and malformed values; each returns checkpoint-disabled-or-mismatched and canLaunch=false before runner inspection. Updated synthetic eligible fixture with exact window. GitHub isolated review run 47991889536 successfully passed 119 of 119 tests, zero failures at commit e8794e2ec4c2d807659a6c4ab6410183676e64b7.

This review preflight change does not grant authority to launch, sign, enable DB rows or deploy. Next actual blockers are independent protected human signer review/approval and merge, exact approved staging request and v3 signed grant, protected Supabase activation migration, verified restricted Hyperdrive role, private Cloudflare runtime deployment and actual staging browser verification with durable receipt. Keep Mike at 93 percent until actual pilot proves the final step. Preserve existing signer key, Batch 002, client production and zero additional spending.

## December 7, pilot exact sequential assignment authorization

User reaffirmed Mike autonomous 93 percent progress display in every response and authorized safe work toward true 100 percent.

Read-only verification: engineering PR16 draft at aac87a3ca8b6bb49f52ba9ddbf5c7c0dc1f976e5 before this update; signer PR14 still open ready for independent review with no reviews, head 4bf3350aca213df21cf4656969b387c5069cc162. Supabase Alpha Dev overnight_checkpoints=0, overnight_tasks=0, enabled=0. Cloudflare trusted runner cb101cae-a2a3-41cd-832e-37fc27cc6844 and Command Center 307635f6-949d-4a87-a4d2-2300914af316 have 0 schedules and remain unchanged. Netlify production deployment 6b00e538bb927938de80a8ce remains ready and unchanged.

Read-only overnight-pilot-readiness.mjs had validated matching grant batch, digest, time window and total task count but did not validate the authorized firstAssignmentId and full sequential assigned range. Added finite safe integer registration.firstAssignmentId >=8000, last assigned safe integer bound, signed grant.firstAssignmentId >=8000 and full registered assignment range inclusion within the grant. Added regression test ensuring altered or unsafe numbers block readiness without runtime inspection. GitHub Actions run 47992116402 succeeded with 120 of 120 tests passing and zero failures, at implementation/test commit 9d0ebe1ec1082ad6accd1c511d4001867acfb660.

Only isolated GitHub review files were changed. No protected signing, approval, Supabase migrations/rows, Cloudflare deployment, Netlify production change, Workflow scheduling or additional spending. The next true dependencies remain independent signer approval and exact staging assignment signature, reviewed Supabase enablement migration, restricted runtime role evidence, private Cloudflare runner and iPhone status deployment, and a successful independently verified staging assignment/browser and durable receipt. Keep Mike's progress estimate at 93 percent pending actual operation; do not claim 100 percent based on green tests.

## December 7 late evening: solo owner protected signer merged and verifier compatibility repaired

Owner selected the solo owner GitHub protected environment approval route, explicitly declined inviting an external GitHub reviewer, and directed continued development. The actual GitHub environment approvals API provided authoritative historical proof: signer repo workflow run 47681244289 completed successfully and its alpha-v2-signing environment review was approved by AlphaActivities, with can_admins_bypass=false. Earlier insistence on an external PR reviewer was not a real architectural requirement. Historical approval DOES NOT authorize any new v3 batch.

Signer review PR14 was redesigned with signer/solo-owner-approval.mjs to verify the CURRENT authenticated GitHub Actions run and its actual GET /actions/runs/{run_id}/approvals review record, exact protected main ref/commit, run identity, owner account, and alpha-v2-signing environment before any signing key is exposed. Its protected workflow uses main-only manual workflow_dispatch, access to Actions:read, no schedule, and preserves the existing Ed25519 key/fingerprint, v2 grants, revocation ledger and protected environment. A signed grant is only proposed in another review PR, never pushed to main directly. CI successfully passed all 31 tests at run 47993630202 and commit 48fb441ed77261b0e4ea88c37d4ff339e0b839ff. Owner-selected solo code path was merged as signer PR14 into signer main at commit 51eff1bc52fcaffe4ddcd8cd063fe38c93cef5be. GitHub readback confirmed workflow 445072297 active. No new v3 request or signed grant exists; no protected v3 signing job has been dispatched.

Found a real integration mismatch in trusted-runtime/overnight-v3-verifier.mjs: the signature verifier's successful evidence had omitted firstAssignmentId, while the owner pilot readiness checker strictly requires the independently signed first assignment. This made a future real pilot unreadiness inevitable. Now the result carries the signed grant.firstAssignmentId, tested through both verifier and readOvernightPilotReadiness with fully composed synthetic trusted ports; the negative shifted assignment range still fails closed. Engineering CI run 47993998842 passed 121 of 121 tests, 0 failures, at review-branch commit 5c38285181c7a4655e6ae2748bbd2aeec0d0870e. Engine PR16 remains draft and unmerged; no Cloudflare deployment.

Latest readback after signer merge: Supabase Alpha Dev overnight_checkpoints=0, overnight_tasks=0, enabled=0, with CHECK ((enabled=false)) hard lock. Netlify Aksarben published deploy remains 6b00e538bb927938de80a8ce. Cloudflare runner version cb101cae-a2a3-41cd-832e-37fc27cc6844 and Command Center version 307635f6-949d-4a87-a4d2-2300914af316 remain unchanged, no cron schedules. No client production modification, real release, new spending or unauthorized execution.

Remaining critical sequence: choose reviewed exact one-assignment staging manifest 0800 and source commit (preview/cloudflare observed 61a05e351c739933f35bf91bd21533b20cedf89f), create time-bounded request on signer main, manually dispatch protected environment workflow and have owner approve that specific run on phone, independently verify grant, provision disabled durable registration and review separate SQL activation migration, connect restricted private Cloudflare executor and owner Command Center, complete one real browser-verifiable staging assignment and durable receipt before calling the system online. The GitHub connector currently lacks an action to dispatch the protected workflow, so an authenticated owner action may be necessary. Preserve $0 spending, staging-only scope and Mike 93 percent estimate until actual verified staging execution.

## December 7, existing Engineering Laboratory 8000 series verified and pilot 8018 prepared

The owner asked to investigate prior 8000-series work before any new assignment. Verified live Cloudflare private Command Center Worker source, which maps original technical synthetic batch 900 to Lab Test 8000, continuing to batch 917 to Lab Test 8017, with a separate Engineering Lab display tab and original signed receipt IDs preserved. The mapping currently supports technical batches 900 through 999, and has no effect on new owner overnight batch 0800 identities.

Alpha Dev Supabase has all eighteen historical technical batches 900 through 917 with no display-number gaps, fourteen verified batches and four blocked batches. Blocked are technical 911/visible 8011 (incorrect bell styling and duplicate wrapper), 912/8012 (wrong red badge background), 913/8013 (failed visual acceptance), and 915/8015 (AI bell wobble correction failed bounded attempts). Batch 903/visible 8003 contains two verified positions. Later fixes 914, 916 and 917 are verified. No technical 918 exists, so 8018 is the next currently unoccupied Engineering Lab display number. No historical records changed.

Added identity and audit functions to tools/development-engine-v2/batch-identity.mjs and three regression tests. They preserve the immutable original technical batch ID and explicitly distinguish Lab Test 8000 from a separate overnight Assignment 8000 by typed canonical keys. The audit rejects duplicate lab technical batches and reports gaps without deleting blocked results. Engineering CI run 47995475482 passed 124/124 tests at commit 8b8b005cee3754425d67ba473278e2f4d10ca32c.

Prepared an isolated unsigned staging candidate at tools/development-engine-v2/requests/overnight-0800-assignment-8018.proposed.json. It is labeled overnight assignment 8018 to avoid reusing existing 8000 through 8017 display numbers, although canonical lab and overnight namespaces remain separate. It proposes one clearly reversible, small visual CSS change to Mike's private queue group accent border from 3px to 5px, only in src/admin/admin.css, pinned to source preview/cloudflare commit 61a05e351c739933f35bf91bd21533b20cedf89f. Offline preparation requires the protected owner signature, exact verified durable registration, no spending, no production, no customer data writes, and visual browser evidence at 390/820/1440. Added strict candidate preparation/unique CSS anchor regression test and a CI path trigger. Final engineering CI run 47995736774 passed all 125 tests, zero failures, at commit 42ee6d8471b0cde6f32f9fcd3f2dc1615549b88e. There is NO authorized, signed, registered, scheduled, staged, or running overnight assignment 8018.

Current post-change verification: Supabase overnight_checkpoints 0, overnight_tasks 0, enabled 0, dynamic batch 0800 0, approval registry 0800 0, hard enabled=false CHECK unchanged. Netlify Mike production site remains ready on deploy 6b00e538bb927938de80a8ce, original published commit 72a6d6a118086308a11b755ca8ab1b6895535222. Private Cloudflare trusted runner version cb101cae-a2a3-41cd-832e-37fc27cc6844 and Command Center version 307635f6-949d-4a87-a4d2-2300914af316 unchanged, both zero schedules. Solo owner protected signer PR14 remains merged and active, no v3 signing run for this pilot. Owner Mike autonomous integration estimate remains 93 percent pending actual live staging verification.

Next protected steps: prepare the exact expiring signer request for this reviewed candidate; owner approves the specific GitHub protected environment dispatch; independently verify signed grant and durable registration; separately review Supabase activation lock migration and restricted Cloudflare role; verify live protected Cloudflare Command Center integration; complete one real authenticated browser visual staging acceptance and durable receipt before reporting the bot online. Preserve existing signing key, legacy batches, client production, and $0 additional spending.
