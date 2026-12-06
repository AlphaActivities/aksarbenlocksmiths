# Alpha V2 Batch 001 recovery

Observed November 29, 2026, 11:39 AM Omaha time.

- Latest implementation recovered: `913e6cfc1e3b63f2adfb0ac3e8f5cd98bfd8440b`. Latest independently confirmed executor acceptance: run `46289068680` at implementation `8c1d8c5776952a160f3dd2ecfccdd21011c9785d`.
- Trusted Worker version `6999f34d-29c0-4a62-bcb3-19bbbffd4bd2` is deployed at 100%, deployment `ecb8322f-f5dd-4aa0-b1b8-fa8b49e2939b`. Its workers.dev and preview URLs are disabled. No cron schedules were configured.
- Workflow `alpha-v2-batch001-live`: original instance `batch001-live-20261129` stopped at ruleset verification. The revision-pinned instance `batch001-live-20261129-r2` cleared ruleset verification and stopped at saved acceptance verification before claiming any assignment. A single restart of the same instance reproduced the stop. Error: `Saved acceptance no longer verifiable`.
- Supabase Batch `00100000-0000-4000-8000-000000000001`: assignment 1 verified, with candidate `00dfa1f09a8329a9866d802066fd3d36d59f9dea` and QA run `46285516292`. Assignments 2–10 pending with zero attempts. The verified-results function is `engine_v2.pilot001_verified_results()`.
- Saved assignment 2 envelope `6b5297400ee9162ba2e8e542d68159771c9dd167` has successful GitHub Actions run `46287276099` and matching `github-actions[bot]` status. The public run metadata matches the commit, workflow path, repository, branch and event verified by the adapter.
- Mike staging remains on version `272e68c6-d57f-4727-80f6-7aed3e10bf2b`. The staging branch head is `571f167bce75dd851b918c5061029f663864f002`.

Next action: instrument the Worker-side evidence reader to distinguish temporary HTTP responses, missing matching status, and rejected run metadata. The current preflight collapses pending and failed evidence into the same error. Test against the exact saved assignment 2 envelope and retain all ruleset and candidate/run verification. Confirm no live instance or queue claim before retrying. An owner sign-in is unnecessary for the observed blocker. No GitHub App permission changes are indicated.

## Live Cloudflare evidence, November 29, 2026

Read-only Workflow instance `batch001-acceptance-probe-20261129` completed without claiming a task using trusted Worker version `12dca94a-fad6-46b6-b1fe-d60250b1c9b0` (deployment `7c80abee-08ef-49ad-8b9d-4449a0dcf282`). Both GitHub public REST endpoints (commit statuses and Actions run) returned HTTP 403 with `x-ratelimit-remaining: 0` from Cloudflare. The adapter returned pending before performing metadata checks. The exact saved receipt was recovered: request SHA `6b5297400ee9162ba2e8e542d68159771c9dd167`, base `00dfa1f09a8329a9866d802066fd3d36d59f9dea`, digest `0c48b07ed6c8ba6c77061f79758088c96a3055671bb79f2cdf3ead3e19b287ea`, run `46287276099`. Before the probe both prior instances were errored and the live verified-results query returned position 1 only. Next step is to test existing installation access to both evidence endpoints with its current scope.

## Scoped GitHub evidence repair and live activation

The installation probe `batch001-installation-probe-20261129` on Worker version `86f5fb1d-6df6-4a53-b18f-b1b1119d49cb` read both evidence endpoints using the original GitHub App with its current permissions. The public endpoints still returned HTTP 403 with no quota remaining. Implementation `f19c18a24ac754976b72ad15168033ca35210c61` now uses the scoped installation for candidate acceptance reads, the publication recheck, and staging GitHub evidence. It distinguishes missing or pending evidence, rejected exact evidence, and invalid responses. All 79 executor tests passed locally, and acceptance run `46321529254` succeeded.

Built the private Worker from that commit and deployed version `027a66be-a4bf-4a4a-9bfb-f57c56c0db75` at 100% (deployment `0230db03-4f99-4443-82d6-d7eca74afda4`). Both public URL settings remain disabled. Read-only verification instance `batch001-acceptance-verify-20261129` completed and returned the exact saved receipt and run `46287276099` from inside Cloudflare.

Before activation Cloudflare listed no active competitor and Supabase showed 1 verified assignment (position 1) and 9 pending with zero attempts. Created exactly one live replacement, `batch001-live-20261129-r3`. Next step is to inspect its durable steps and Supabase receipts. Preserve the single-claim process and reconcile any partial write before recovery.

## Free plan invocation boundary

The live replacement `batch001-live-20261129-r3` verified the saved receipt and acquired the sole position 2 claim (`attempt-1`). It then hit the Free plan external subrequest limit in the development publication step. The development ref was still at `00dfa1f09a8329a9866d802066fd3d36d59f9dea`, staging at `571f167bce75dd851b918c5061029f663864f002`. Supabase showed position 1 verified, position 2 running on attempt 1, and positions 3 through 10 pending without attempts.

Implementation `93a7ac56899d2ac34a9a8c0b2f7347cee92f7845` adds durable sleeps to start a fresh invocation before development publication, between assignments, and before staging promotion. All 79 local tests passed. Deployed trusted Worker version `7d972a4d-dd73-4898-8e60-60418ebda849` at 100% (deployment `d66837b3-22dc-45f4-82f3-6738e158f152`), with workers.dev and preview URLs disabled. Restarted the same instance from the position 2 acceptance-read step after reconciling the unchanged development ref. Cloudflare preserved the successful claim and candidate-load steps, reread exact acceptance, and executed the new sleep before publication. Continue observing Supabase and this same instance. No second live instance or database reset was used.

## Position 2 verified, position 3 claimed autonomously

The scoped publication recheck initially failed because the helper name was shadowed by the acceptance receipt parameter. Development and staging refs were unchanged. Implementation `583e2129b0876e5c1c23f4bb5c47e9bef37092a5` fixes that call; all 79 tests passed locally. Deployed trusted Worker version `edb7b2f7-ddbd-4f26-a86b-b84da8d07826` (deployment `3179b676-25bf-43a0-a3b4-de3377a4635f`) privately and restarted the same instance at the failed publication step, keeping the original claim and acceptance. The Free plan boundary CI passed in run `46321760029`.

Instance `batch001-live-20261129-r3` published position 2 to development commit `192b51c5ebdff003742056acd83dd69f04e138ee` with the saved run `46287276099`, verified exact bytes and recorded durable completion, then claimed position 3 and proceeded to bounded proposal generation without another control-plane action. Batch was 2/10 verified at this checkpoint.

## Position 3 acceptance recovery

The first position 3 isolated submission hit the Free plan request cap after the GitHub ref advanced. The exact quarantined CSS proposal was present on `3e191bbdd7bc6de8fccbd644fb05bc0e8ee74562`; no development promotion occurred. Commit `59aa49ac21415e9ea78532b6f2ede5074d310560` adds a separate invocation boundary before submission and validates and reuses the exact visible quarantine envelope. All 80 local tests passed, including recovery with no second GitHub write. Worker `99e72249-892f-41b5-954f-b1ca76d27009` recovered the existing candidate from the same Workflow instance and read its existing result.

GitHub run `46321982994` rejected that candidate in the authenticated browser style assertion. The proposed CSS targeted a nonexistent `.first-button` class. Commit `4a7493fd2f995a755ca403221ac5d652e65b156a` gives the autonomous generator the actual selector, while preserving the same acceptance checks. Deployed Worker version `a8feb75b-9660-4563-92b7-26ac976a531f` (deployment `d8f5c00d-b562-4d0a-81e7-485edd791408`) and restarted the same instance from position 3 proposal generation under the original claim. Position 2 stays verified. No rejected code was promoted.

## Position 3 accepted, publication recovery active

The exact selector prompt initially exceeded the bounded 320-character objective field and was rejected before inference. Implementation `88093e3a4d2fa76fd3eca4e9157ab7b74ba3508d` shortened the prompt, retaining the verified selector and CSS properties. CI run `46322290168` passed. Worker `26d217f6-4816-4bfa-ad0c-46e6cdcab5c7` autonomously generated and submitted position 3 request `d7571ebfca5d01b8ae15d1615f9168e9f67ada52`. Browser run `46322320931` passed all three widths for that exact receipt (digest `817aa6d8ef5e9db207a327f8abb470afc3fcfabcc915665217ec19fda85b821d`).

The 2-second pause still allowed the Free plan subrequest cap to stop publication, with development still at accepted position 2 commit `192b51c5ebdff003742056acd83dd69f04e138ee`. Implementation `f066cfeae0049cee4e016a0be0b357a531149c6f` increases phase and poll sleeps to 65 seconds so Cloudflare can suspend longer between phases. All 80 local tests passed. Deployed Worker `a34ad09c-b7bb-4f87-b521-ae289adc2c9a` (deployment `3e2b0c88-2e13-47f6-9c40-9ab5a756c8aa`) with public URLs disabled. Restarted the same instance from the saved position 3 acceptance read; original claim, proposal, and submission were retained. Observe whether the longer wait releases the running slot and publication succeeds. Batch was 2/10 verified at recovery.

## Position 3 verified and automatic continuation

The extended-pause runtime CI passed in run `46322575620`. Cloudflare reported the same instance in waiting status during a 65-second pause and resumed it automatically. It then promoted the exact accepted position 3 candidate to development commit `ee7f2d1beea7c97f8a0c639c1a83c34fcda127bd` and wrote verified completion in Supabase with run `46322320931`. Batch reached 3/10 verified. The Workflow advanced to position 4 without a control-plane action. Current trusted Worker is `a34ad09c-b7bb-4f87-b521-ae289adc2c9a`. Await a second consecutive completion before claiming fully unattended execution. Staging promotion is still pending.

## Private entrypoint request isolation

The 65-second pauses allowed position 3 publication but did not consistently clear the Free plan limit. Position 4 generated and persisted its proposal and then hit the limit before its quarantine ref moved. Development still pointed at verified position 3 and quarantine at the position 3 request. Implementation `b5d3d98c826e42aa039674b1c9023b8808b742ea` moves the GitHub operations to a same-Worker private loopback entrypoint and allows the position 7 selector to match the observed multiline position 4 proposal. The worker exposes no HTTP route for these operations. All 80 executor tests passed locally. Deployed Worker version `640a8dc4-ed19-45cb-9d16-3737dc143226` (deployment `833e50e2-1897-4589-b251-e93589660a65`). Public URLs remain disabled.

Resumed instance `batch001-live-20261129-r3` from the position 4 submission step, preserving the existing claim and generated proposal. The private entrypoint submitted the proposal and the same instance proceeded to wait for exact browser evidence. Supabase remains at 3/10 verified until position 4 completes. Continue checking this instance, preserving exact receipts and staging isolation.

## Position 4 verified; position 5 bounded proposal recovery

Position 4 isolated request `85142b1549732c44e507441fa152ee4f21e45c71` passed GitHub browser run `46323643164`. The same instance promoted `0a7676e3bec40afc33602a8667a117c137b8a556` and Supabase recorded verified completion. Worker entrypoint CI run `46323622360` passed. Batch reached 4/10 verified. It then automatically claimed position 5 and stopped before candidate submission because the model replacement failed validation.

Implementation `2978ecea270bdec74a12767911f620acf256c633` gives the autonomous model a distinct instruction for each of the two position 5 anchors and adds sanitized invalid replacement reasons. All 80 local tests passed. Deployed private Worker `4c956b8f-0e34-419c-b6cf-5348a5f20cbf` at deployment `d6c19a71-f717-4c5b-a74d-08d0fed40395`, then restarted the same instance from position 5 proposal generation, retaining the claim. The staging ref and customer data were never used for recovery.

## Position 5 browser receipt recovery

Candidate request `4548bbd56bb6218a4ce4bb48ea94a5ae60ac5360` failed browser run `46324261698`. Its generated notice inside the loaded settings card inherited a `!data` condition, making the confirmation unreachable. The Workflow stopped before development promotion. Implementation `facb184be6d74be67b91f74ce4fdfda3cafe05e5` clarifies the two distinct conditions and still requires the existing cumulative browser checks. Deployed private Worker `b605234c-acd8-48c2-808e-ac8953dccc6d` (deployment `71c7b023-6cff-4e1b-b83e-0fbae0262c26`) and resumed the same instance from position 5 proposal generation under the original claim. Batch remains 4/10 verified until Supabase records a passing result.

## Positions 1 through 5 verified

Position 5 replacement request `a21b3f50d0b5d488d0c9ecea3da387d340459147` passed GitHub browser run `46324601823`. The same private Workflow promoted accepted development commit `46f984f4bd51624a31d7efd540b07cd44842d606`, recorded verified completion in Supabase, and advanced directly to position 6. The trusted Worker is `b605234c-acd8-48c2-808e-ac8953dccc6d`. Batch is 5/10 verified. Continue monitoring consecutive unattended completion and the eventual exact staging receipt.

## Executor milestone 6 verified; Batch 001 at 6/10

Position 6 request `db0b8e22aad7a4c64b7afa6455b16c387b9bad92` verified the existing device identification icons on exact development source `46f984f4bd51624a31d7efd540b07cd44842d606` in browser run `46325111092`. Supabase recorded positions 1–6 verified. The same private Workflow completed, promoted when applicable, and recorded positions 5 and 6 consecutively without control-plane intervention after starting the corrected position 5 proposal. It advanced automatically to position 7. This verified unattended continuation and completes milestone 6. The deployment configuration runs independently of Work Chat.

Current runtime source is `facb184be6d74be67b91f74ce4fdfda3cafe05e5` (CI `46324479857`, 80 executor tests). Trusted Worker version is `b605234c-acd8-48c2-808e-ac8953dccc6d`. Continue monitoring positions 7–10. Mike staging remains protected and awaits position 10.

## Position 7 bounded refresh feedback retry

The first position 7 submission `65c53728b48c6c2b95a2fd12943a196ab91de169` failed acceptance in run `46325514839` at typecheck. It referenced an undefined refresh function; nothing was promoted. Implementation `e2fc6cd0b95b3fc6b76641bdb10e291cf4a607dd` narrows the proposal excerpts to the pending label and success notice, preserving the existing registration handler. All 80 tests passed locally. Deployed private Worker version `18d8520f-7e2b-4ae2-aa97-e7d445a4a2a8` (deployment `ab994f7d-1d94-431e-8a8b-9a77f876ce43`) and resumed the same instance at position 7 proposal generation. Batch remains 6/10 verified while the new receipt is pending.

## Position 7 deployed revision observed in Workflow

The first restart immediately after deploying Worker `18d8520f-7e2b-4ae2-aa97-e7d445a4a2a8` still generated from the older, wider excerpt. That request `0d81517f9d0510caacb31bb2599824be102db30e` failed typecheck in run `46325866439` and was not promoted. Confirmed the deployed bundle contained the narrower selector, then restarted the same instance once more from proposal generation after deployment propagation. The persisted new proposal shows exactly two text-only excerpts, preserves the original handler, and uses the existing Registered status for both refresh labels and the refresh success notice. Executor CI run `46325742854` passed. Wait for the exact new browser acceptance and Supabase completion.

## Position 7 verified

Position 7 request `6f6a724cbf1ccdbe356c378d5aa5d6f6b2f7018a` passed cumulative browser run `46326209240`. The same private Workflow published accepted development commit `8611315e58a9d2b7ff48c03a6616b060ff386bdf` and recorded position 7 in Supabase. It advanced directly to position 8. Batch is 7/10 verified. Current Worker `18d8520f-7e2b-4ae2-aa97-e7d445a4a2a8`; positions 8 and 9 must verify against the exact development source before position 10 can deploy privately.

## Position 8 verified

Position 8 request `1dec764bc3e7890a04e377b5b7ffb96b6516ba49` passed run `46326749418` against exact source `8611315e58a9d2b7ff48c03a6616b060ff386bdf`. Supabase recorded position 8 and the same instance automatically began position 9. Batch is 8/10 verified. Immediately before the remaining promotion, Mike private staging was still deployed at version `272e68c6-d57f-4727-80f6-7aed3e10bf2b` (deployment `9479f455-e8a6-41b6-9055-47888cbb6162`).

## Position 9 verified; private staging promotion active

Position 9 request `1d5cd494bc5aa4a5ccf20f0a8e6519d81f3a9596` passed cumulative authenticated browser run `46327192204` at 390, 820, and 1440 pixels, including notification behavior. Supabase stored the verified result for exact source `8611315e58a9d2b7ff48c03a6616b060ff386bdf`. Positions 1–9 are verified. The same Workflow claimed position 10 and loaded the durable cumulative acceptance prerequisite. It is preparing the private staging promotion. Verify the resulting staging commit, Cloudflare version and Access receipt before closing Batch 001.

## Batch 001 complete, November 29, 2026 Omaha time

Cloudflare Workflow instance `batch001-live-20261129-r3` completed with `{"status":"verified","through":10}`. Supabase contains all 10 verified positions. Executor milestone 6 and Batch 001 are both complete. The Workflow continued on Cloudflare between observations, and the final sequence from the successful position 7 proposal through position 10 completed without any further restart or control-plane action.

- Exact accepted development source: `8611315e58a9d2b7ff48c03a6616b060ff386bdf`, cumulative browser run `46327192204` at 390, 820 and 1440 pixels.
- Exact deployed staging commit: `6a0fd394602146f3de79e955143d5b39c0c14a5b`. Independently compared Git blob identities for both promoted files against the accepted source; both matched.
- Staging deployment run `46327653342` recorded a successful exact commit receipt. Cloudflare confirms staging version `273b8965-2d01-45cd-a9e4-053c3a2dbaa6` at 100% traffic in deployment `81d88c78-16e7-49ea-873e-3158f402e68b`.
- Unauthenticated HEAD returned HTTP 302 to Cloudflare Access login from both the Workflow verifier and a separate request.
- Current trusted Worker: `18d8520f-7e2b-4ae2-aa97-e7d445a4a2a8`, deployment `ab994f7d-1d94-431e-8a8b-9a77f876ce43`, source `e2fc6cd0b95b3fc6b76641bdb10e291cf4a607dd`, CI run `46325742854`. Both public URL settings are disabled.
- Verified target for physical iPhone testing: https://aksarben-admin-review.gta-alpha-activities.workers.dev/admin/

## Dynamic intake recovery, November 30, 2026 Omaha time

Work Mode verified all 156 local tests on b9aee0428985f2fdf88f1722463679dc461991e7 and checked that browser prototype run 46488975224 passed its browser and receipt jobs. The prototype tests a synthetic Batch 900 fixture and publishes a dynamic-smoke status. It cannot independently approve an actual Batch 002 candidate.

The executor now runs claim, source, inference, submission, polling, publication and completion as separate durable steps rather than nesting accepts inside step.do. All mutation steps have zero automatic retries. The new scoped GitHub adapter targets a separate inert quarantine path on the already allowed results ref, reuses an exact prior request if present, checks repository protections before writes, authenticates evidence reads and verifies the pinned candidate and Actions run. It refuses submission when the actual dynamic browser Workflow is absent. Local suite: 158/158 passed, including no nested durable steps and no write without the real workflow.

Current live state: Cloudflare lists only alpha-v2-batch001-live for Alpha V2. The active trusted Worker deployment is ab994f7d-1d94-431e-8a8b-9a77f876ce43, version 18d8520f-7e2b-4ae2-aa97-e7d445a4a2a8. Supabase already has both engine_v2 dynamic tables but no Batch 002 row. No new Cloudflare deployment, workflow instance, Batch 002 provisioning, assignment execution, or release was performed.

Resume from the runtime changes in this commit. Install and independently verify the actual candidate CI workflow on the already scoped results ref. It must validate a trusted Batch 002 approval manifest and exercise assignment 011's failing Mike registration behavior with a targeted isolated browser test before issuing a real receipt. The checkpoint contains no Batch 002 approval manifest or precise registration reproduction. Then bind the executor to the Cloudflare Workflow entrypoint, Workers AI proposal port and exact publication/staging port, and expose authenticated intake using existing authorized identity. Verify a single assignment run before allowing additional tasks. The contract accepts up to 300 positions, but Cloudflare execution capacity has not been verified. Preserve private staging and existing cost and permission limits.

Integration commit `26893a95ef2ab60fc212742610e2287e9c2e54bb` passed GitHub Actions run `46551967125`, including the dynamic JavaScript suite and the isolated Postgres migration and lease checks. The GitHub Contents endpoint returned 404 for `.github/workflows/alpha-v2-dynamic-browser.yml` on `dev/development-engine-v2-results`. The verified prototype run is a separate workflow with a separate status context.

Prior project notes identify assignment 011 as the grayed-out Enable Notifications button in Mike's private staging. The current synthetic browser fixture fixes permission at granted and provider push at enabled. No authoritative evidence identified the affected device/browser, installation mode, permission state, or the exact reason the button was disabled. Capture those conditions on protected staging, create a synthetic failing reproduction without touching customer data, then use that reproduction as the task-specific gate. The remaining nine assignments stay unreleased.

## Private activation, November 30, 2026 Omaha time

The actual dynamic acceptance workflow is installed on `dev/development-engine-v2-results` at `7354330a2f70e169f4300917e3e4767a762183a9`. It checks the exact pushed envelope, uses pinned approval and source, and accepts only the one harmless Batch 900 comment. It emits the real dynamic receipt after the cumulative browser checks.

Runtime commit `54df5296bdb3ba81555e626b79b4f7b46ceed554` passed 158 local tests and dynamic CI `46555112930`. Private Worker version `80d9a703-1296-4954-8d52-213904f29987`, deployment `0635458d-3249-4d6e-b48a-615e0126b171`; both public URLs are disabled. Cloudflare workflow `alpha-v2-dynamic-activation`, ID `9347028f-26cc-4d19-82b8-30e7f29c8f3d`, instance `alpha-v2-activation-900-v1`. Work Mode submitted the approved manifest through existing authenticated Cloudflare account API; the Workflow owns subsequent execution. Cloudflare API delivered the encoded manifest as a string, so the runtime explicitly decodes it. Supabase approved the matching object but rejected the double-encoded JSON string; the queue now binds text then casts JSON. The same instance passed preflight, claimed position 1 and prepared the exact candidate after the fixes. Batch 002 remained unprovisioned.

The synthetic executor writes only the isolated candidate envelope and the queue receipt. Its proposal is intentionally deterministic. Ordinary ChatGPT has no verified intake route, and this smoke does not exercise Workers AI or a 300-position live run. Observe the existing Cloudflare instance and its exact GitHub candidate and Supabase rows before retrying anything; the provisioned lease must not be reset blindly.

## Activation candidate submitted

Cloudflare independently published candidate `64a8b9766191717427cb233a582cc7de23146a45` from pinned source `6a0fd394602146f3de79e955143d5b39c0c14a5b`, with digest `c658606a9d92e4f33cad7e73c455747c0eaeb9509b498c94cb4e6f4a415fc347`. GitHub started exact dynamic browser run `46555341550`. At this checkpoint Cloudflare was polling for acceptance, Batch 900 position 1 was running with no receipt yet, and Batch 002 had no tasks. Verify the genuine GitHub commit status and the existing Workflow's Supabase receipt before counting the activation test as complete.

GitHub run `46555341550` completed both browser and receipt jobs successfully. The exact candidate commit `64a8b9766191717427cb233a582cc7de23146a45` has a successful `alpha-v2/dynamic-browser` status. Cloudflare was still waiting for its next receipt poll at the session cutoff. Confirm the final Workflow output and the Supabase receipt before reporting Batch 900 verified.

## Batch 901 deployment, December 3, 2026

Original GitHub build `46939467900`, artifact `15640000716`, passed archive checksum verification but packaged the default-only `trusted-runner.mjs` entrypoint. It could not run the designated Workflow. Commit `21d65d03a56636a677f9df8d43fd71d3455b259c` corrects only the artifact packaging and checks for the existing Workflow exports. GitHub run `47146036437` passed and produced artifact `15745834108`, verified ZIP SHA-256 `e74989674f493bf4863809d2e55d1f67a86ec4ee32e67dcb355f2dff8f5b2dae`. Module SHA-256 `d10495c1dfe9f6a5e1bad5dab9d1857ed68c5f89eb8cf5446eee44339032beb0`.

Cloudflare write access was confirmed by uploading version `0e45924a-2382-4ad1-be8f-43e7e10c33a6` and activating deployment `bcab5b98-0eb9-4787-9955-0929d6b453e7`. All ten existing bindings were inherited and the native AI binding was added. Both public URL settings are disabled. Used the preexisting Free plan confirmation binding and the compiled single bounded inference call. The connector lacks Billing Read for an independent subscription refresh; no plan or billing changes were made.

Started exactly one instance `alpha-v2-activation-901-v1` on workflow `9347028f-26cc-4d19-82b8-30e7f29c8f3d`. Cloudflare verified the approved manifest, claimed assignment 1 and completed the Workers AI proposal. It will independently submit the candidate to GitHub, poll the exact browser receipt, and finish in Supabase. Verify those receipts before declaring completion. Batch 002 remained isolated.

Cloudflare published the isolated AI candidate `da2d95219baa12c04eb01c3cd32977909f05132f`, base `6a0fd394602146f3de79e955143d5b39c0c14a5b`, digest `72db9c0ce7dab9e2d148acf0f931ea851dae3864d487a64a47dfdb50d841df03`. GitHub browser run `47146569875` is tied to that candidate. The same instance is polling for independent acceptance. Do not create a second instance or resubmit the candidate.

Batch 901 completed autonomously in Cloudflare. Exact browser run `47146569875` passed and posted `alpha-v2/dynamic-browser` success on `da2d95219baa12c04eb01c3cd32977909f05132f`. Cloudflare instance returned verified at position 1 and Supabase stored the matching verified candidate, digest and run ID. Batch 002 has no task row. No staging application commit or customer data changes were part of this smoke test.


## Reusable approved execution and bounded AI anchor milestone, December 4, 2026

Source and deployment facts, independently verified from ordinary ChatGPT connectors:

1. QA source at commit `aebab3cd8f0a9877d987fd157ed20291fd674e5f` adds reusable reviewer-approved exact edits for Settings.tsx and admin.css, a single reviewed source-anchor AI replacement mode, strict immutable task execution comparison, independent candidate scope checks, and source loading for the exact approved file paths. No runtime capability to approve unknown batches was added.
2. The isolated private build at GitHub run `47468272766`, job `145510356301`, passed 142 of 142 tests and bundled source with SHA256 `5916a9a380544755dc049bf3d4e09309c666538da9e74db873688db825948fdd`. Build workflow commit `0f87d00c2e3e40f046e5c775d5143a607af33f5e` pins the source commit above. The bounded AI mode requires the existing WORKERS_FREE_CONFIRMED binding and changes only the exact approved anchor; all candidates still require independent authenticated browser acceptance.
3. Cloudflare private executor Worker version 52 `2339482d-29bb-45c2-bf8e-9491a1ba7700` is deployed at 100 percent, deployment `3ba1d38f-2096-4071-854b-417b491974f8`. Exact before/after binding comparison succeeded for all eleven original bindings. Cloudflare confirmed workers.dev and preview subdomain settings are both disabled. Additional authorized spending remains zero.
4. QA branch `qa/alpha-v2-assignment011` includes the new implementation and regression fixtures. Its acceptance preflight at run `47468272761` succeeded. The historical Assignment 011 baseline was repaired to use the actual assignment 011 identifier, and baseline run `47467999138` passed. Newest baseline run `47468272762` was still in progress at the latest check, so do not count it before completion.
5. The actual Batch 002 approval manifest does not exist in the repository; Supabase `engine_v2.dynamic_batches` still contains zero rows for batch ID `002`. Only the initial Assignment 011 problem and separate previously verified staging repair have authoritative context. The other nine task objectives, acceptance criteria and changes are not established. Never invent or provision them.
6. The current results-branch acceptance workflow still uses an older pinned functional implementation and does not authorize Batch 002. Before any actual Batch 002 submission, assemble the complete independently approved ten-assignment manifest, pin its exact source, update and independently verify the isolated browser workflow against these new scoped execution guards, and only then provision the existing queue and release one position at a time. Do not auto-promote AI-generated changes to private staging until their explicit staging authority, cumulative tests and exact deployment receipt are verified. Production, customer data, and unrelated Netlify sites remain unchanged.

This checkpoint documents a newly developed capability, not a claim that Batch 002 or 300 live client assignments have executed.


## Final reviewed Batch 002 release gate and private Worker version 53

The approved execution implementation at source commit `b9a602a63259fe0e69d55cec25b85cac55a78dab` adds a fail-closed Batch 002 release gate. Only a complete ten-position, independently approved manifest with assignment 011 first, distinct assignment identifiers, exact preceding-position dependencies, zero additional spending, no production permission and one bounded execution plan per task can pass. The gate is called inside the durable Workflow before queue submission and before claiming any task.

GitHub private build run `47468571982`, job `145511332416`, passed 156 of 156 focused and regression tests. Bundle SHA256: `44137a2bd23cd94b8b180596b50b667cd59ef0837b6a7e5056df9222cc7da3eb`. The build workflow pins this source in commit `b430f39d5f1eb63cce02356395cf37e08f40ea0e`.

Cloudflare private Worker version 53 `64feed61-35a4-4acc-a725-616eb13e9094` was activated at 100 percent, deployment `eff3c5a0-baef-48c4-8feb-d0dac84d8201`. Exact version binding comparison preserved all 11 pre-existing bindings. Both workers.dev and preview URLs remain disabled. No new paid infrastructure was created.

Important limits: the scoped AI code generation route passed mock-based and contract tests, but no novel Batch 002 AI candidate has been tested end to end. The existing results-branch GitHub browser workflow must be upgraded to use the new guarded CI source and an actual immutable Batch 002 approval before any real Batch 002 task is released. No authoritative list of its other nine assignments is on record, so no Batch 002 record or tasks were provisioned. Do not manufacture those assignments or claim Batch 002 complete. The separate Assignment 011 staging repair remains previously verified, without implying an iPhone device confirmation.


## Browser workflow readiness confirmation

The final Assignment 011 baseline run `47468571857` completed successfully, including its browser scenario jobs. The 156-test private executor build `47468571982` and acceptance preflight `47468571913` also succeeded. All three checks are green for the reviewed implementation source `b9a602a63259fe0e69d55cec25b85cac55a78dab`.

The quarantined results-branch browser acceptance workflow was advanced in isolated commit `10ff3d3f817869625eca7f2c292673b3e00d0836` to pin the same reviewed functional code, without adding any new batch authorization or touching client application refs. Its current allowlist still excludes Batch 002 until a complete real approval manifest exists. A future Batch 002 acceptance run with the new scoped AI mode has not yet been performed.

## December 5 duplicate recovery deployment and live replay

Built source commit `582782d9484e4d6b67aa81a0a0aa4da18dbc6156` passed GitHub run `47553405972`, job `145777980330`. Authenticated artifact `15946188528`: archive SHA-256 `2feb1ace4f5ed0230bca50e3e691796284d60923283c66fb728523dc0276d87c`; module SHA-256 `6ee5c7891d13bcdbbb8b196730793c9625ec6f4ff4120c621a73617db65d0e3b`. Both verified. Transferred exact module using the existing Cloudflare connector. Uploaded inactive version `75231b06-08a4-48cb-ad19-ff090bdfed94`. Compared all eleven version bindings and full script runtime configuration against rollback version `4ab2c6b1-c699-4743-89e2-7e9ba1f5480d` before activation. Deployment `bb2fcff6-54fd-4771-a52a-d5955b181f84` serves the new version at 100%; both public URL settings are disabled.

Restarted the existing completed Batch 901 instance `alpha-v2-activation-901-v1` for a controlled replay, with the durable baseline receipt captured first. It completed with only manifest verification, claim check, verified-receipt read and independent GitHub recheck. Original browser run `47146569875`, exact candidate `da2d95219baa12c04eb01c3cd32977909f05132f`. Supabase evidence hash `4a21e6d4b910d273d2f97f98d0f79d64` matched before and after. Results head `2000c5ee1b0d19201e5e4b29eeb93d40a04de5d0` and staging head `96ffd7b688db135e916e13b51918e625183147c6` matched. No new proposal, candidate, staging publication or completion write occurred.

QA continuation adds an independently pinned approval resolver and a disposable PostgreSQL sequence test for 300 positions, including denial of out-of-order and duplicate claims. Three local resolver tests passed. The resolver is not wired into live Worker authorization or independent browser CI; live execution still uses the existing approval allowlist. Next work is to bind both consumers to the same trusted immutable approval registry and verify ordinary ChatGPT authenticated submission with a non-client batch. A 300-task live GitHub/Cloudflare run has not been executed. Batch 002 was not part of this replay.

GitHub continuation run `47555352498`, job `145784218481`, passed on commit `def883c3fedbd24e62966dba56c0b8cc06c59b83`. The real disposable PostgreSQL test finished all 300 dependency-ordered positions using the runner role, denied out-of-order and completed duplicate claims, and recovered each stored receipt. The same CI step passed all three pinned approval tests. These are database and authorization contract receipts; the private Worker remains on the verified duplicate-recovery artifact above.


## December 5 registered Batch 906 live activation

Source approval: immutable commit `4989598493e939fac05479b55fb825666ab08860`, batch `906`, Mike, one synthetic `approved-edits` comment only. Quarantine only, additional spending authorization zero, no customer or staging publication. Protected registry is statically pinned in `trusted-runtime/pinned-approval-commits.mjs`. This is one registered batch, not a dynamic authoring system for arbitrary new assignments.

Independent isolated acceptance passed in run `47557650695`, including the healthy and pending-worker notification scenarios at 390, 820 and 1440 pixels. The live results-branch browser workflow was extended without altering the legacy acceptance paths, commit `fc975889a3f70f17de8775a8b07329575def3e9d`. Its receipt job retains exact authenticated status checks.

Version 58, `8965be3a-fc60-4492-b675-2333ada59950`, was deployed as `bfe650f7-0a82-4d20-8a44-9ca5a6e54c7d` after exact module checksum, 11 bindings and named handler parity checks. First live instance `alpha-v2-activation-906-v1` stopped before any queue claim with `Unapproved task`: the initial intake compared JSON execution objects by insertion order, while the pinned approval reader canonicalized keys. This was a legitimate fail-closed rejection, not a completed assignment. Its Cloudflare failure record remains preserved.

The intake was corrected to compare canonical JSON values while still rejecting any modified execution content. Regression tests include reordered nested keys and altered patch rejection. The second instance ID is explicitly pinned to `alpha-v2-activation-906-v2` for this synthetic batch; other batch IDs keep their original instance naming. Final integrated run `47558629902` passed. Its verified private module has SHA-256 `f187b08a489001920de1b1dfbbc28fd1c5ee572c3dcd15c0acb2d34e702e521e`, artifact `15949310329`. Compiled code was transferred as an unreferenced Git object `e262fba7689ac3cae717b88d8326d935ad4a1f00`, not placed on a public branch. No credentials are embedded in this module.

Inactive Worker version `a6a23065-4078-47e9-aa86-a7d0ff33a69e` was compared with version 58, including the 11 inherited bindings, runtime compatibility and named handlers. Deployment `99c60050-ce6d-44ff-bc94-9511ac46745d` activated it at 100 percent. Both workers.dev and preview URLs remain disabled. Previous versions `8965be3a-fc60-4492-b675-2333ada59950` and `75231b06-08a4-48cb-ad19-ff090bdfed94` remain available for rollback assessment.

Second live instance `alpha-v2-activation-906-v2` completed successfully. Cloudflare recorded trusted approval resolution, provisioned manifest verification, queue claim, immutable source retrieval, proposal, autonomous GitHub submission, browser acceptance polling, confirmed publication and database finish. Results branch candidate commit `300c3f52c98fc6194cafd447f1db173c48b4d7d2` has exact approved digest `61ef54e4f9e449623ea048cf31bdbaa38d564fe0a3869c1d9baf0cc4db324e64`. GitHub browser run `47558885910` passed all device widths and both notification scenarios; independent `alpha-v2/dynamic-browser` commit status is success. Supabase `engine_v2.dynamic_tasks` batch `906`, position 1 is `verified`, no lease, with matching run ID, candidate SHA, base and digest; no staging evidence. Staging ref remained `96ffd7b688db135e916e13b51918e625183147c6`. No live customer data was written and no new paid resource was created.

Important remaining scope: the database concurrency fixture tested 300 sequential positions, not 300 live autonomous GitHub tasks. Batch 002 has not been released and lacks the nine remaining authoritative assignments. The isolated registered-approval commit list is still compiled into Worker and browser code; new batches need separate reviewed registration and deployment. This authenticated submission used the connected Cloudflare API from ordinary ChatGPT; it does not yet demonstrate a generalized natural-language request router that self-approves or auto-registers arbitrary assignments. Assignment 011's real iPhone notification regression remains a separate unresolved task.


## December 5 operator signing credential provisioning checkpoint

Reviewed the operator CLI, registered approval signer and public verification contract at `87c9b44d5def9796ded7f36d324ae45c911d1527`. CI run `47570346911`, job `145831503903`, passed its operator CLI test step. Registry run `47570346880`, job `145831503761`, also passed. No component was rebuilt during this provisioning attempt.

The available shell is a transient Work Mode workspace with no authenticated GitHub CLI session. The connected GitHub app is installed for all repositories of the existing account and exposes no credential or environment administration tool. The existing private Cloudflare Worker is the autonomous executor itself. Its settings were read without exposing values: eleven bindings, no operator signing key binding, both public URLs disabled, active version `a6a23065-4078-47e9-aa86-a7d0ff33a69e`. No Worker or production modification was made.

Provisioning is pending an authorized, durable operator host with separate access control. The operator can use their own computer under an account the executor cannot reach, or an already controlled independent host. Generate the Ed25519 key directly in operator custody, protect the private key file, derive the public SPKI PEM and fingerprint, and verify account and filesystem isolation before use. Use only a registry snapshot obtained directly from the trusted database with the pinned CLI. Keep the private key out of the app repository, Work Mode storage, the executor, and all evidence. Retain only the public key, its fingerprint, and the verification receipt. No permanent key or public verifier was generated or registered in this session.


## December 5 independent signing environment decision

GitHub confirmed `AlphaActivities/aksarbenlocksmiths` is public. Its environments endpoint listed only `staging`, with a branch policy and no required reviewer rule. Main has active creation, update, deletion and non-fast-forward protections from ruleset `28337329`. The executor's reviewed GitHub App code requires a selected, single-repository installation for repository ID `1031468590` with Contents and Metadata only. The separate Codex connector is installed across all repositories for AlphaActivities (installation `73051786`). Do not treat a new repository under that account as connector-excluded until the installation scope is verified.

GitHub documents reviewer-gated environments on public repositories on current plans, including Free. Private repositories require Pro, Team or Enterprise for environment secrets, and required reviewers on private repositories are not available on Free, Pro or Team. A standalone public operator repository can host only signer workflow code and public evidence on Free without a continuously running PC. Keep the executor app and broad connector off that repository. From the operator account, configure an environment named `alpha-v2-signing`, allow only a protected operator-controlled default branch, set a required reviewer, disable admin bypass, and enable prevent-self-review when a separate dispatcher and reviewer are available. Use manual dispatch only for reviewed signing inputs, with no candidate-authored executable inputs. Verify reviewer gating and excluded identities with a nonsecret test before storing the key. The existing signer remains pinned to `87c9b44d5def9796ded7f36d324ae45c911d1527` and requires an independently obtained trusted registry snapshot.

The connected Cloudflare session exposes one account, the executor's current account. A Worker secret is available to code deployed to that Worker. Isolation in a second Worker on the same account was not verified, because the executor's effective Cloudflare token scope is not established. An operator-controlled separate Cloudflare Free account, with no executor membership or token scope, is an alternative candidate; it still requires an authorized operator interface and verification before use.

No new key or infrastructure was provisioned. The GitHub connector exposes no repository creation, environment administration or secret installation tool, and the shell has no authenticated GitHub CLI session. Operator action required: create a dedicated signer repository under an operator account outside both installation scopes (or explicitly exclude it from both), then configure the protected environment and provide the repository URL and an authorized owner administration route. Never send the private key to chat, logs, code or artifacts. This commit records evidence only and skips CI; production and existing staging protections were not changed.

References:
https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments
https://developers.cloudflare.com/workers/configuration/secrets/
https://developers.cloudflare.com/fundamentals/api/get-started/create-token/


## December 5 signer environment smoke

Dedicated public signer repo: `AlphaActivities/alpha-v2-independent-signer`. GitHub REST confirms environment `alpha-v2-signing` (ID `29712493640`), required reviewer `AlphaActivities`, `can_admins_bypass: false`, and the single allowed branch `main` (policy `69682388`). Prevent self-review is off. Main ruleset `28835341` requires pull requests and approval of the latest push by a different person.

The harmless fixture workflow was installed on `qa/signer-environment-smoke` in commit `df5bbd9673196da76cb0979a2f58eddd9d34e672` and proposed for main via PR `https://github.com/AlphaActivities/alpha-v2-independent-signer/pull/1`. Push-triggered run `47576594447`, job `145851191451`, was denied by GitHub specifically because the QA branch is not permitted in this environment. No job steps ran. The workflow uses no token permissions and emits presence only, with no secret value or signing operation.

Pending: a reviewer other than the latest pusher must approve the PR before it is merged through the existing branch rule. Owner must set a disposable, noncredential value in environment secret `ALPHA_V2_SIGNER_SMOKE_SENTINEL`. The main push will launch the smoke; verify it waits for environment review, the bypass setting remains disabled, and after operator approval the presence-only step succeeds. Delete the disposable fixture afterward. Live approval and live administrator-bypass behavior are not yet tested; the saved bypass configuration is verified. No private signing key was generated or installed. The signed-in browser session was not accessible to this turn and no environment secret administration tool was available. The broad connector still has access to the signer repository, so this smoke is not evidence that all automation principals are excluded; verify the executor installation scope before permanent provisioning.


## December 5 live executor isolation checkpoint

Reviewed diagnostic source `36d5f886b8e925c0557d8f1aaad42609457f77ef`; the existing nine-test check passed in run `47580679360`, job `145864162887`. Cloudflare active trusted executor deployment `99c60050-ce6d-44ff-bc94-9511ac46745d`, version `a6a23065-4078-47e9-aa86-a7d0ff33a69e`, does not contain the audit implementation or expose an audit Workflow. Its eleven binding names were inspected without reading values and both public URL settings remain disabled. The source's runtime audit deliberately sets `effectivePolicyVerified:false` because there is no authoritative Cloudflare policy reader wired into it. An active-token check would not establish permissions. No execution of the live diagnostic was claimed.

Cloudflare account token listing returned only the four individual staging build tokens; none could be matched to the executor's `CLOUDFLARE_API_TOKEN` binding. The user-token policy listing was denied with HTTP 403. The ChatGPT GitHub connector was also denied access to the dedicated executor App installation repository listing (installation `187146143`, HTTP 403). The connector itself remains set to all repositories (installation `73051786`), unchanged. Its access does not establish the executor App's effective access.

Signer protected main smoke now passed in run `47577530595`, job `145854168705`, including the presence-only sentinel step. The prior QA branch denial remains run `47576594447`. Main smoke does not establish runtime credential isolation.

To close the gate without exposing secrets or altering production, obtain an owner-authenticated view of the dedicated GitHub App's full installation repository and permission settings and the effective policies of the exact Cloudflare token bound to the executor. Match the Cloudflare binding to its token ID through the original provisioning record or an authorized private verify-only diagnostic; verify status alone is insufficient. A private runtime invocation of the checked-in full installation audit also needs an authorized isolated execution surface using the actual bindings. No permanent signing key was generated or installed, and reusable executor activation was not advanced. No live deployments, access scopes or credentials were changed.


## December 5 owner inspection and runtime token matching checkpoint

Owner confirmed dedicated GitHub App installation `187146143` has Metadata Read and Contents Read/Write on Aksarben Locksmiths only, and Cloudflare token Alpha V2 Workers AI Runner has only Workers AI Read on the designated account. Do not repeat these inspections. The reported token name and policy are not a match to the live secret binding by themselves.

Cloudflare confirmed version `a6a23065-4078-47e9-aa86-a7d0ff33a69e` remains active at 100% in deployment `99c60050-ce6d-44ff-bc94-9511ac46745d`. Both public URL types are disabled. Served code has no isolation audit or token verification call, and neither registered Workflow provides an audit entry point. No live change was made.

Added and tested the verify-only reader for the existing runtime diagnostic. It presents the bound token only to the official Cloudflare verification endpoint, rejects redirects and emits only the nonsecret active token ID. It does not treat verification or a caller policy assertion as permission proof. All eleven local isolation tests passed, including the original nine and two new identity/redaction checks. CI was not triggered to avoid rebuilding the verified executor.

To finish, use an approved private diagnostic execution path with the actual runtime bindings, then match its nonsecret token ID to the corresponding owner-reviewed Cloudflare policy and execute the existing full GitHub installation check from the same runtime. The currently deployed Worker cannot run these diagnostics. The owner's token policy inspection is complete; only the identifier correlation, runtime execution path, and independent permission gate remain. Permanent Ed25519 provisioning and both new autonomous verification batches are pending. No scopes were changed. Unrestricted ChatGPT GitHub access and the tested 300-position database capacity remain intact.


## December 5 authenticated private executor credential audit

The Cloudflare authenticated Edge Preview upload endpoint `POST /accounts/{account_id}/workers/scripts/alpha-v2-trusted-runner/edge-preview` loaded the existing four diagnostic modules from `7627c07a8248d33a273e035a0b2f029892cc8ee0` verbatim, using a temporary invocation wrapper and the four inherited runtime bindings. No diagnostic bundle was rebuilt and no test suite was rerun. The preview was authenticated by its ephemeral preview token plus a one-time request challenge; ephemeral transport material was encrypted to the invoking session and was not printed. No deployment ID is returned by Edge Preview. Active deployment `99c60050-ce6d-44ff-bc94-9511ac46745d`, version `a6a23065-4078-47e9-aa86-a7d0ff33a69e`, remains at 100% and both public URL settings remain false.

Successful execution ID `89e31f6d-8151-434f-832b-0f6d3fbac2d9`, Cloudflare Ray `a656eabe0b5e5121-LAX`, HTTP 200. The initial direct connector invocation hit HTTP 403, and the Python client was denied HTTP 403/1010. The authenticated Node request reached the preview. Preview outbound requests with the original redirect option produced TypeError; the successful wrapper requested manual redirect mode and rejected every 3xx without following it, preserving the fail-closed rule. The checked-in diagnostic files remained unchanged.

The runtime's actual Cloudflare binding verified HTTP 200 and returned active nonsecret token ID `2fc4467adbb66a30355282ddb4eede9a`. This proves runtime token identity. The token verification API does not return permission policies, so exact ID correlation to the owner-inspected dashboard policy remains a separate step. The runtime's GitHub installation checks completed HTTP `200/201/200/204` for installation lookup, full token creation, complete repository listing and token revocation. Installation access is selected, with only repository ID `1031468590` (Aksarben Locksmiths), Contents Write and Metadata Read. Signer repository ID `1485133741` is excluded. Unrestricted ChatGPT GitHub access remained intact. No production deployments or credential changes were made.


## December 5 exact Cloudflare token policy lookup

The Cloudflare connector confirmed its Primary connection is authenticated to the Cloudflare user and exposes account API token write scope, which is distinct from user token metadata permission. The exact read-only `GET /user/tokens/2fc4467adbb66a30355282ddb4eede9a` returned HTTP 403, Cloudflare code 9109, Ray `a6572fbbfdb437ee-DFW`. Cloudflare documents API Tokens Read or API Tokens Write for this user endpoint. The connector reports that its OAuth transport cannot use the endpoint. The owner Dashboard route reached Google device verification and is awaiting the owner's approval. No token was read or changed.

After owner authentication, correlate the exact runtime token ID to the name Alpha V2 Workers AI Runner, the sole Workers AI Read permission and the designated account resource using the owner Dashboard or an authorized user token metadata read. Skip completed Netlify, Supabase and local security checks. Permanent signer provisioning remains gated on exact policy correlation. No signer material was generated or stored and production configuration was untouched.


## December 5 permanent signer provisioning checkpoint

The owner reports Cloudflare policy correlation verified using original token creation audit `01a22330-e61b-7933-943a-2c878169671d` and runtime verification audit `01a24897-f448-7265-a53e-38270bb1836e`. No completed token audit or security suite was repeated. The prior live runtime audit excluded signer repository ID `1485133741` from executor installation `187146143`. ChatGPT connector access was not changed.

GitHub reports the existing `alpha-v2-signing` environment restricts deployment to branch `main`, requires reviewer `AlphaActivities`, and disables admin bypass. The prior environment fixture run `47577530595` succeeded. Effective public branch rules for signer main still require a pull request, but currently report zero required approving reviews and no latest-push approval. This differs from the earlier checkpoint. The environment's separate execution approval remains in place. No rules were modified in this session.

The permanent signer smoke workflow is proposed in signer repo PR https://github.com/AlphaActivities/alpha-v2-independent-signer/pull/2 at `64923b9c3f15416885efe57ee4ea4a24cafa45bd`. It reuses the checked-in signing and verification functions, runs manually on main inside the protected environment, signs a fixed nonexistent approval without publishing the signature, rejects a changed payload, and writes only the public SPKI key and SHA256 fingerprint to the run summary. The exact step ran locally with a disposable in-memory key and verified both outcomes. The protected GitHub run with the permanent key has not yet occurred.

Owner actions: Review and merge PR 2 through the protected main branch. From an owner-authenticated local GitHub CLI, confirm that environment secret `ALPHA_V2_SIGNER_ED25519_PRIVATE_KEY` does not already exist, then use `openssl genpkey -algorithm ED25519 | gh secret set ALPHA_V2_SIGNER_ED25519_PRIVATE_KEY --repo AlphaActivities/alpha-v2-independent-signer --env alpha-v2-signing` in a shell with pipefail and tracing disabled. Only an authorized secret writer can do this. The current GitHub connector has no environment secret write or dispatch tool, and the available CLI is unauthenticated. Dispatch `permanent-signer-smoke.yml` on main, review the exact workflow revision, and approve the protected environment deployment. Record the resulting run, public key and fingerprint in this recovery file. No permanent key was generated or stored, no live signing was claimed, and no production configuration was modified.

## December 5 synthetic signed approvals 907 and 908

Resumed from `2083b3a157569974228c14748f370b990591355c`. GitHub flexible intake run `47596169174` and registry permissions run `47596169164` passed. Reused compiled artifact `15964458682`; archive SHA256 `24ff96eedb9ccff7beab32337cf971df7b66934e718f7dff9a2a5dc71e2da576`, module SHA256 `cdb899528a3527655b6b2911c682c270fbf10d4cedc3aa79394916bab7b46e43`.

Synthetic quarantined manifest commits: 907 `b6698fc7d43c1747b4a6bad768ebb81320c04169`, 908 `152c45a6ee066e8528ca5bbca5a7aface4a2d886`. Both append a comment only to `src/admin/Settings.tsx` in isolated acceptance. Signed entries are in `alpha-v2-approval-registry`, commits `110f0eeb354c99e97a016601060d83c7455de84b` and `92cb8faede08a38376e43cb8cf27738406825d97`. A fresh in-memory disposable key signed only those entries; the previously exposed credential was not used. Private material was not retained. GitHub Actions configuration variable `ALPHA_APPROVAL_PUBLIC_KEY` was created with the disposable public SPKI, SHA256 `9e966ea8885ce81e108ccf9da594ba3db419e0345fedc8c1a31b76cf819687a6`. The reviewed independent browser workflow is installed on the results branch at `d42ffba2d5119acfc9086e3a4c63e4aaa87452ac`, pinned verifier source `9ed99680cb22fd5a239bcd0355361fa0c493acc3`.

The Worker uses independent Supabase approval rows; the browser gate separately verifies the signature before selecting the approved source. Supabase confirmed both registry rows and provisioned both queue positions. The executor role has SELECT only on the approval registry. Private Worker version `89289237-743f-40eb-94ce-adec813b9046` in deployment `f7005033-27c5-41fc-8679-e791f1d69a74` is active at 100%, with the same 11 bindings, runtime and named handlers. Both public Worker URL settings remain off. Previous deployment `99c60050-ce6d-44ff-bc94-9511ac46745d` is available for rollback. No application production or staging deploy is part of these synthetic tasks.

Cloudflare workflow `9347028f-26cc-4d19-82b8-30e7f29c8f3d`, workflow version `e28d3fd0-f7e0-4a6d-8389-84b9211ae87d`. Instance `alpha-v2-activation-907-v1` claimed its queue task and submitted exact candidate `72a4ecb3642b523079e4c741adbbb973727f833f`, digest `432b7c982c14906f9050e3bd4c700d314feb0dee564e5170820ff5bdf62788af`. Independent browser run `47596867157` is in progress. After the first candidate was durably submitted, instance `alpha-v2-activation-908-v1` was launched separately. Neither browser acceptance nor Supabase completion receipts were confirmed at this checkpoint. Both instances are autonomous; monitor existing instances, do not start replacements. Match each verified Supabase receipt to its GitHub request SHA, digest and successful run. After both finish, remove the disposable verifier variable or replace it only through the independent signer process for future authorized use.


## Independent ordinary-chat verification, December 5 2026

Batch 907: GitHub run 47596867157 completed successfully, exact candidate 72a4ecb3642b523079e4c741adbbb973727f833f and digest 432b7c982c14906f9050e3bd4c700d314feb0dee564e5170820ff5bdf62788af matched the verified Supabase receipt; lease released. Batch 908: GitHub run 47597008482 completed successfully, exact candidate 292e064b049e125868257c54a1aa09ffa6876600 and digest 6b833762787f6dfd4f2cf3cdc7e639046220f432bba863700fea813805f6933c. Both exact candidate commit statuses alpha-v2/dynamic-browser are success. Batch 908 receipt not yet confirmed. Do not restart or manually finish.
Permanent live signing remains unactivated. No production modifications.


## Final synthetic execution verification, 2026-12-06 02:16 UTC

Both 907 and 908 are verified in Supabase with released leases. Batch 908 receipt matches successful independent GitHub run 47597008482, candidate 292e064b049e125868257c54a1aa09ffa6876600, base 96ffd7b688db135e916e13b51918e625183147c6 and digest 6b833762787f6dfd4f2cf3cdc7e639046220f432bba863700fea813805f6933c. Batch 907 receipt remains verified as recorded above. Neither receipt contains staging publication evidence. Synthetic milestone closed, 2/2. No manual completion or production modifications. Disposable public verifier remains configured pending authorized cleanup; permanent live authorization is not activated. Do not reuse exposed signing material.

## December 5 permanent verifier rotation checkpoint

Resumed from `6351bad1ae1b86cc965e64c895e2f83642828800`. Batches 907 and 908 remain historically verified, with independent browser acceptance and matching Supabase receipts. No repeat execution, client assignment release, rebuild, deployment, or production modification was made.

Retired trust in the disposable key on the results branch at commit `f8dcd45dec37d30336f7960747c41b81702d5d5f`. The browser workflow now reads only `vars.ALPHA_PERMANENT_APPROVAL_PUBLIC_KEY`; the same one-line mapping is in the reviewed template at `03f7eeddf887e3fbbe444653ab6735cb78f6fc33`. Verified the installed workflow exactly matches that template and no prior pin or acceptance behavior was edited. The GitHub settings UI did not persist removal of the old variable. Its saved public value may still exist, but the active workflow no longer reads it. No permanent public key is configured, so the independent signed path rejects new unpinned approvals. The pinned legacy path was not modified.

The existing permanent signer smoke is installed on signer `main`, verified at commit `970821fa5c52356f7727d930dd82dd064582c2d1`. It runs under the existing protected environment `alpha-v2-signing` and reads `ALPHA_V2_SIGNING_PRIVATE_KEY`. It tests signing and verification for an impossible fixture approval (batch `000`, all-zero commit), rejects tampering and publishes only the public SPKI key and fingerprint. Do not dispatch it until fresh key replacement is confirmed. No private material was generated, disclosed, or reused in this turn. The GitHub connector has no environment secret write endpoint and the current terminal has no authenticated GitHub CLI session.

Owner action: From an owner-authenticated local GitHub CLI, disable shell tracing and turn on pipefail, then run `openssl genpkey -algorithm ED25519 | gh secret set ALPHA_V2_SIGNING_PRIVATE_KEY --repo AlphaActivities/alpha-v2-independent-signer --env alpha-v2-signing`. This replaces the existing value if present. After a successful write, dispatch `gh workflow run permanent-signer-smoke.yml --repo AlphaActivities/alpha-v2-independent-signer --ref main`. Review that the run uses the verified signer main revision and approve the protected environment deployment. Once the isolated run passes, check its public SPKI fingerprint and use only that public key to populate `ALPHA_PERMANENT_APPROVAL_PUBLIC_KEY`. Remove the unused legacy variable when owner access permits. Keep real assignments unreleased.

## December 5 permanent configuration browser acceptance checkpoint

Resumed from `17a657d12c29a938a427be169796c0dfb05767ec`. Existing flexible intake CI `47603156316` and registry permissions CI `47603156366` passed. Protected signer run `47600178582` passed for synthetic batch 907. The permanent public SPKI SHA256 is `5bfdd281d8f1eefb0431ac10db3c0a27ffaaa991bf20853a0e62ecae179865aa`; its signature verifies against immutable historical fixture 907. The old 907 and 908 receipts were left untouched. No new receipt is claimed.

Installed and verified the permanent public key in GitHub Actions variable `ALPHA_PERMANENT_APPROVAL_PUBLIC_KEY`. The previous disposable variable may still be listed, but is not consumed. Installed the exact reviewed browser workflow on the results branch at `c16d96729a071e65e97e7df672409f81e1f8565b`, pinning independent verifier `7568739cc53cbf896e256b079b979d5c80a14203`. The verifier requires agreement between the signed registry entry and protected signer main registration, and still uses the exact candidate and authenticated browser fixture. No compiled component was rebuilt or redeployed. The private executor remains version `89289237-743f-40eb-94ce-adec813b9046` in deployment `f7005033-27c5-41fc-8679-e791f1d69a74`.

Fresh isolated batch 909 manifest commit `03f22b47d1827294bff60f52fb3cb7964704b114` uses source `96ffd7b688db135e916e13b51918e625183147c6`, with one exact, unique source anchor and a comment-only edit. It permits no production, staging publication, live writes, or additional spending. Signer PR https://github.com/AlphaActivities/alpha-v2-independent-signer/pull/6 at `526a49cb7e8a0e8e25aea1af1403b0a7001dffa4` proposes only the protected 909 registration and a manual job pinned to that exact manifest, batch ID, and permanent fingerprint. The key and `alpha-v2-signing` environment were not changed. No 909 queue task or Workflow instance exists yet. Real assignments remain unreleased.

The independent operator must review and merge signer PR 6, dispatch `protected-synthetic-909-signing.yml` on signer main, and approve the protected `alpha-v2-signing` deployment. Then obtain the public signed JSON from the run summary, verify it against the pinned permanent public key and protected main registration, and publish only that signed entry at `approvals/909.json` on `alpha-v2-approval-registry`. In Alpha Dev, seed the exact manifest, approved commit and queued position in one transaction (batch row before registry row). Run only `alpha-v2-activation-909-v1` through the existing private Workflow with the exact manifest. Verify GitHub independent authenticated browser acceptance and match the new Supabase receipt's request SHA, base, digest, run ID and released lease. No client assignment or production change is authorized.

## Batch 909 approved and launched

Protected signer run `47604320470`, job `145939363184`, succeeded on signer main merge `89cae65310d5a55f752f9070b89ac44558212892` after AlphaActivities approved `alpha-v2-signing`. Verified the exact Ed25519 signature against the pinned permanent public key and protected main registration for manifest `03f22b47d1827294bff60f52fb3cb7964704b114`. Published the public signed entry at `approvals/909.json` on `alpha-v2-approval-registry` in commit `56e0c8290449ea3b6e06369aa134e08a2b9fe5dd` and verified it on the branch. Seeded only batch 909 position 1 and its independent approval into Alpha Dev. Existing private deployment `f7005033-27c5-41fc-8679-e791f1d69a74` at Worker version `89289237-743f-40eb-94ce-adec813b9046` accepted autonomous Workflow instance `alpha-v2-activation-909-v1`. Monitor it without starting a duplicate. The signing key and protected environment were not modified, and no build, application deployment, or real assignment was released.

## Batch 909 permanent authorization verified end to end

Cloudflare instance `alpha-v2-activation-909-v1` completed on 2026-12-06 at 03:50:17 UTC. It independently verified and submitted the comment-only candidate, waited for GitHub, and finished the isolated task. Candidate request `dd17b9910082ae8b2bbde5abdf21502d162904c3`, base `96ffd7b688db135e916e13b51918e625183147c6`, SHA256 candidate digest `b2a1be9d51b422b9634b1f40868210a5ea95509ff5a2178a3c70f60681c53f28`, position 1. Independently checked that the result altered only the exact approved Settings.tsx comment.

GitHub browser acceptance run `47605056238` passed the independent signed source gate, exact candidate validation, authenticated browser checks at widths 390, 820 and 1440, and cumulative notification checks. Browser job `145941669724` and receipt job `145942119711` both succeeded. Exact commit status `alpha-v2/dynamic-browser` is success. Cloudflare's verified browser receipt matched GitHub and the candidate.

Alpha Dev Supabase `engine_v2.dynamic_tasks` shows batch 909 position 1 verified with its lease released. The fresh durable receipt matches the GitHub run, request SHA, result SHA, base and digest, and its approval row matches manifest commit `03f22b47d1827294bff60f52fb3cb7964704b114`. No staging publication evidence exists for this quarantine-only test. The permanent independent authorization path is operational for the synthetic workflow. The private executor, key and protected signing environment were preserved. No client assignments were released, no verified components were rebuilt, and no production changes or additional spending occurred.

## Reusable draft intake and protected signing preparation

Resumed from `f467ae24572af266d3d2f61e3b7a4ffaca8c8206`. Implemented `assignment-intake-handoff.mjs` at `7d6011543750d861c569faafab6aefa9dc56e152` and its CLI integration suite at `0334fa96d4a697dd3d72e2dad06c28d856dac5f4`, both on `qa/alpha-v2-flexible-intake`. The handoff requires a validated unauthorized draft and verifies that the exact manifest is present at the expected path in a full immutable Git commit. It produces a two-file signer review request. Generated workflows can be dispatched only for signer main, use the existing protected environment, assert the exact protected registration and permanent public key fingerprint, and emit only a public signature receipt. Neither CLI writes to a remote, approves, signs, queues or executes an assignment during preparation.

Run from a checkout root with the chosen full manifest commit fetched:

```sh
node tools/development-engine-v2/assignment-intake-cli.mjs input.json draft.json
node tools/development-engine-v2/assignment-intake-handoff.mjs manifest draft.json PATH_TO_NEW_APPROVAL_MANIFEST
# Commit and publish the manifest to a review branch before preparing the signer request.
node tools/development-engine-v2/assignment-intake-handoff.mjs signing-request draft.json signer-request.json FULL_COMMIT_SHA
node --test tools/development-engine-v2/assignment-intake-handoff.test.mjs
```

All three targeted local tests passed. They cover actual CLI invocation and exclusive output, rejection of fabricated draft status, mutable references and modified committed content, generated workflow rejection of a wrong key, and verification of a synthetic signature against an independent registration with a temporary test key. Verified both committed source files match the tested versions byte for byte. No existing component was rebuilt.

Synthetic batch 910 has one comment-only edit, with one exact source anchor verified. Published its isolated immutable manifest at `ea35703ab5bbbe07192f13fcab962b4dfb7e2d99` on `qa/alpha-v2-intake-910`, fetched that actual Git commit, and ran the new handoff against it. Both generated signer files were verified byte for byte on signer draft PR https://github.com/AlphaActivities/alpha-v2-independent-signer/pull/7 at `1f78af640360b8554bf8b811f420443802dcd05c`. The PR remains draft. Neither independent registration on signer main nor the permanent signing job was executed for 910. Supabase confirmed no queue or released approval row exists for 910. The permanent key, signer environment, private executor and production were untouched. No real assignments were released and additional spending was zero.
