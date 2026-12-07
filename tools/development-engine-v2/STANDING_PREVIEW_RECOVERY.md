# Alpha V2 delegated preview recovery checkpoint
Date: 2026-12-06
Scope: Mike, isolated loading screen improvements only
Intent: one owner authorization for routine private staging improvements, never per-assignment approval within the signed scope

## Created and isolated
- App branch: feat/alpha-v2-standing-preview, PR #6 against qa/alpha-v2-intake-911.
- Independent signer branch: review/standing-mike-preview-v1, PR #9 against signer main.
- Old per-batch authorization PR #8 remains draft, not merged or executed.
- Exact Batch 911 assignment remains available in the qa/alpha-v2-intake-911 branch.
- New code permits existing scoped-ai-multi plan at draft intake and adds Entrance.tsx to the narrowly allowed proposal path list.
- New signed standing policy checker requires exact permanent signer key fingerprint, signed fixed grant, active dates, fresh independent revocation ledger, unchanged zero-cost no-production rules and two allowlisted files.
- New transport-neutral standing preview gateway validates source anchors before requesting immutable registration and private workflow dispatch.
- Trusted runtime now has a gated fallback for independently signed standing manifests ONLY when there is no registered batch, the standing flag is explicitly enabled, and a pinned permanent verification public key is present. Existing deployed Worker has not been changed.
- Independent signer code and workflow only use permanent signing secret within existing protected environment.
- Proposed isolated DB provisioner grants EXECUTE only to a separate NOLOGIN role, explicitly not to alpha_v2_runner, anon, or authenticated.
- GitHub Actions suites test JS policy, signer and disposable SQL, no deployment.
 
## Must remain true
- Never move permanent private signing key into Worker, ChatGPT, GitHub source, Netlify, or Supabase.
- Never have the same identity both write and independently sign arbitrary grants.
- Never grant the existing alpha_v2_runner permission to register its own manifests.
- No production, live customer-data writes, credentials, purchase, or infrastructure permission changes in a standing grant.
- Netlify production and Cloudflare staging remain separate.
- Revocation lookup must fail closed on network error and be refreshed on every activation.
- Any grant outside exact path/mode/client/expiry policy must require new independent authorization.

## Remaining integration tasks
1. Review and merge signed policy PR #9 only through the existing independent authorization process.
2. Run the protected one-time signing workflow after initial authorized owner approval; verify fingerprint and signed artifact.
3. Publish signed standing entry and revocation ledger in independently controlled protected source; pin public verification key. Signer workflow now starts automatically when its reviewed policy merges to main, but still requires the existing protected environment authorization. Artifact contains only signed grant and public key. Signing alone does not activate anything.
4. Wire trusted Worker to fresh protected signed grant, revocation ledger and immutable batch from the dedicated registration port. Do not allow caller-provided approval, public URLs, or an unsigned fallback.
5. Additive function and separate NOLOGIN provisioner role are verified in Alpha Dev. Create a separately authenticated provisioning service using that role without granting alpha_v2_runner register privilege or copying protected signer private key.
6. Verify private Cloudflare Workflow API dispatch uses existing instance ID convention, idempotent manifest hash, strict registration and no public Worker route.
7. Extend private staging publisher from legacy 011/902 Settings.tsx-only exception to signed standing allowlist with independent tests and protected staging branch preflight. Never touch Netlify production.
8. Add explicit visual browser acceptance on 390,820,1440 widths for bell, badge, reduced motion and no overlap; existing browser fixture proves functionality, not necessarily appearance.
9. Execute actual Batch 911 through this delegated pathway and physically inspect it on iPhone.
10. Only then describe routine private staging as fully automatic. Record durable Supabase and Cloudflare receipts for each run.
11. Current repo paths in approved ai intake and trusted runtime have changed on development branch; build CI must pass after each change before deployment.

## Baseline evidence
- Prior synthetic Batch 910: Cloudflare instance alpha-v2-activation-910-v1 complete, GitHub acceptance run 47609980366 and matching engine_v2.dynamic_tasks durable receipt, synthetic only.
- New policy tests: GitHub Actions runs 47676121504, 47676182332 and 47676367126 successful, subsequent revisions must be checked afresh.
- Signer tests: GitHub Actions run 47676247576 successful.
- Database provisioner: successfully validated on disposable PostgreSQL (GitHub Actions 47676671932). Applied additive migration alpha_v2_bounded_standing_preview_provisioner to Alpha Dev Supabase. Post-migration queries verified NOLOGIN alpha_v2_standing_provisioner with EXECUTE, and denial for alpha_v2_runner, anon, authenticated. Batch 911 remains absent.
- Production Netlify Mike site: ready deployment verified by read-only connector.
- Cloudflare alpha-v2-trusted-runner bindings include AI, ALPHA_V2_QUEUE, GITHUB_APP_ID, protected GITHUB_APP_PRIVATE_KEY, WORKERS_FREE_CONFIRMED. No standing verification public-key binding exists as of this checkpoint.
 
## Spending and release
Authorized additional spend: $0
Client production changes: none
Signer key rotation: none
Client release: none
Standing authorization activated: no

## Execution checkpoint 2026-12-06T18:11Z
- Owner-protected GitHub signing succeeded: run 47681244289; signed grant verified against pinned permanent Ed25519 public key. Signed entry published through independent signer PR #10 to main with revocations file.
- QA signed grant and browser tests green, including Batch 911 scope. New visual fixture requires 390/820/1440 widths, count states zero, one, three and 105, no overflow, required bell/badge/pill styling.
- Quarantine branch workflow upgraded through PR #7, merged commit 8063dbddc52f85032dc2bf9cc02c3a63e188308e. No candidate accepted yet.
- Actual Batch911 manifest registered in Supabase engine_v2.dynamic_batches, one dynamic_task (queued before dispatch), source 96ffd7b688db135e916e13b51918e625183147c6, AI mode scoped-ai-multi, no spending or production permission.
- Cloudflare Worker private alpha-v2-trusted-runner upgraded with standing grant verification, pinned public key and new two-file staging publisher. Preserved all 11 preexisting bindings plus two standing settings, total 13, and all four named exported handler groups.
- First Cloudflare Workflow alpha-v2-activation-911-v1 errored at first read-only authorization step, due to unsupported fetch redirect:error option in Workers. No source/staging modification from this failed attempt.
- Fixed source to redirect:manual and HTTP 200-only acceptance; QA signing/regression and bundle runs 47683385544 and 47683389370 passed. New private Worker version 55d2db9c-b9fe-41f3-a096-44787dcaeaa5 deployed, original handlers and 13 bindings verified.
- Restarted SAME existing Cloudflare instance using supported status:restart. Authorization resolution, immutable Supabase manifest verification, task claim, source read and AI proposal all succeeded. Current Workflow running at durable before-submit sleep for independent GitHub browser acceptance. Await actual browser receipt, Supabase durable finish and private staging before claiming success.
- Existing production Netlify deployment and private staging branch remain unchanged at this checkpoint. Zero additional spend authorized. A separate unattended provisioner identity remains to be wired: registration this run was via trusted owner-connected Supabase operator after grant verification, not an autonomous provisioning service.
- Recovery: inspect Cloudflare instance alpha-v2-activation-911-v1 first, and task engine_v2.dynamic_tasks for batch 911. Do not create a second instance or overwrite a running leased task. Observe GitHub Actions dynamic browser status on results branch. Stop on unverified failure, do not bypass browser acceptance or production guards.

## First real Batch 911 acceptance result and recovery 2026-12-06T18:19Z
- Cloudflare instance alpha-v2-activation-911-v1 restart passed signed standing authorization, immutable registration, database claim, source read and Cloudflare AI proposal, then published a quarantined GitHub candidate commit 639c764bbaae9ef4afcf14071d74efa06aee3707.
- Independent browser run 47683758002 ran authenticated functional and service worker scenarios, but failed in newly added visual harness with JavaScript SyntaxError. GitHub marked acceptance failure; Cloudflare workflow errored with 'Acceptance failed' before staging. No private staging publication.
- Source audit of AI-generated candidate showed it used #17233a dark bell and dark pill border instead of required gold #e4c48d, and introduced duplicate nested .c1-launch-bell wrappers. DO NOT promote this candidate even after visual harness repair.
- Enhanced visual harness to test precise gold bell and pill border colors. Corrected incomplete source anchor and bug from String.replace replacement containing literal $' characters by changing to replace(needle,()=>injected). Corrected isolated QA audit checkout, fixture path, and compiler cwd. Repeat visual audit is workflow run 47684529165; inspect result before trusting.
- Supabase engine_v2.dynamic_tasks batch 911 is currently 'running' with lease present and no evidence after the failed Cloudflare Workflow. Do not auto-reclaim or clear lease without the established guarded recovery mechanism. Previous Cloudflare instance errored and must not be restarted blindly.
- Verified signed grant continues active and unrevoked; owner should not have to reapprove a scoped redesign. A new bounded assignment ID with tighter AI objective and independent evidence is the safe next iteration, once corrected visual harness and conditional browser worker are pinned and verified. Existing failed Batch 911 is NOT complete.
- Signed grant is published at signer main, Cloudflare trusted runner live version 55d2db9c-b9fe-41f3-a096-44787dcaeaa5, 13 original/new bindings. Netlify production remains unchanged, private staging branch prior SHA 96ffd7b688db135e916e13b51918e625183147c6, no spending authorized.
- Full unattended secure registration service not yet connected; this Batch was registered by ChatGPT via owner Supabase connector after verifying signed grant, not self-authorized by the runner.

## 2026-12-06 20:11 UTC durable recovery checkpoint
- Netlify site 1468843e-3044-4988-a4d8-c9bb7ba6e87a retained ready deploy 6b00e538bb927938de80a8ce. GitHub preview/cloudflare branch unchanged at 96ffd7b688db135e916e13b51918e625183147c6. No client production or staging deployment performed.
- Cloudflare workflows alpha-v2-activation-911-v1 and alpha-v2-activation-912-v1 definitively errored on independent acceptance; GitHub runs 47683758002 and 47684992025 respectively failed, with 912 confirmed dark badge RGB(23,35,58) instead of required RGB(169,47,48).
- Restored durable database truth with existing lease-bound engine_v2.dynamic_finish: both batch 911 and 912 task 1 now 'blocked', original leases cleared, JSON evidence explicitly cites failed GitHub runs and no staging/production publication. Readback verified both.
- Implemented automatic failure recording inside dynamic-assignment.mjs around source, AI proposal and browser acceptance, using step.do 'blocked' and existing queue.finish(...,status blocked) through queue.fail lease preserving interface. Workflow returns status blocked, not verified, without calling publish or staging. Tested negative paths and database-failure propagation in independent CI.
- Added deterministic gold bell, gold pill, red badge and no duplicate outer wrapper preflight to scoped-multi-proposal.mjs. Added up to three bounded same-scope Workers AI proposal attempts with explicit failure feedback, no new file permissions and no client publication. Relevant suite passed https://github.com/AlphaActivities/aksarbenlocksmiths/actions/runs/47695759329.
- IMPORTANT: these improvements are in QA branch only. Live private Cloudflare worker remains previous version 55d2db9c-b9fe-41f3-a096-44787dcaeaa5 and has NOT been upgraded with new failure recovery and bounded retry logic. Need reproducible bundle CI then 13 binding/handler parity check before deployment. A new batch 913 not registered or launched. Autonomous unattended registration identity remains incomplete.
- Next: verify Visual fixture robustness for 390px counts, strengthen code/visual contract, rebuild and deploy private runner with no production modification, register new signed-scope batch 913 safely, run and verify independent browser and durable Supabase receipt, publish private staging only if all acceptance succeeds. No additional spending and no customer production writes.

## 2026 12 06 20:25 UTC, successful real private Batch 914 checkpoint

Batch 914 fully VERIFIED. Cloudflare workflow instance alpha-v2-activation-914-v1 completed successfully and returned {status:verified, position:1, sha:a9c85e054bf735f046ff3ac59d29e8ac9b3378e8}. All 19 workflow steps finished, including staging publication, independent staging verification and durable Supabase finish.

Independent GitHub browser acceptance run https://github.com/AlphaActivities/aksarbenlocksmiths/actions/runs/47697057249 COMPLETED SUCCESS. Synthetic authenticated fixture passed 390px attention3, 820px attention1, 1440px attention105 with 99+ cap, and 390px attention0 hidden. Existing functional notification/device and healthy/pending worker tests passed. No physical iPhone inspection is claimed.

GitHub automatically published exactly two authorized client source files to private preview/cloudflare branch SHA a9c85e054bf735f046ff3ac59d29e8ac9b3378e8 with [skip netlify]. Staging GitHub deployment run https://github.com/AlphaActivities/aksarbenlocksmiths/actions/runs/47697315217 COMPLETED SUCCESS with trusted commit status alpha-v2/mike-private-staging. Exact Cloudflare Worker aksarben-admin-review active version 19c4fa72-70a4-4433-8839-6a9852601048, status description confirms access=required. Private iPhone Safari preview URL https://aksarben-admin-review.gta-alpha-activities.workers.dev/admin/.

Supabase Alpha Dev engine_v2.dynamic_tasks batch 914 position1 status verified, lease cleared, evidence contains acceptance run 47697057249, staging commit a9c85e054bf735f046ff3ac59d29e8ac9b3378e8, staging run 47697315217. Prior 911,912,913 tasks remain blocked, leases cleared and failure evidence preserved.

Cloudflare trusted executor alpha-v2-trusted-runner active version 453c004c-9fdf-415e-bfe6-df38dcaefa2a, 13 original and standing bindings, four handlers preserved. Bounded AI local proposal self correction and lease checked blocked failure handling implemented. Standing owner grant mike-private-preview-v1 valid until 2027 12 06 UTC, no new owner approval needed for four batches.

Netlify aksarbenlocksmiths site ID 1468843e-3044-4988-a4d8-c9bb7ba6e87a current production ready deployment 6b00e538bb927938de80a8ce, unchanged. No new spending authorized, no live customer writes or production updates.

Remaining outstanding: user physical iPhone Safari inspection of greeting and notification. Intro may appear once per Safari browsing session. Attention count requires positive existing count. Fully unattended new assignment registration still not implemented: batch 914 registration invoked via owner connected Supabase interface after signature check, not a separately authorized unattended provisioner. Preserve NOLOGIN isolation and least privilege, do not grant direct service role to public runner. Finish automation registrar in further scoped work before claiming every future assignment is unattended.

## 2026 12 07, Batch 916 verified real Mike private preview correction

Exact owner-signed standing grant preserved. Batch 915 attempted exact gentle bell wobble but bounded AI output failed strict keyframe preflight. Cloudflare marked 915 blocked, Supabase lease cleared, no staging publication. Improve feedback, do not bypass negative test.

Batch 916 successful end to end with CSS only. Private executor version dc34362d-aa36-4377-90ff-035fc0d55444 retained 13 existing bindings and four named handlers. Owner authorized actual Supabase registration via private management connection, not autonomous unattended registration. AI proposed candidate and independent authenticated GitHub browser run 47747579246 passed including precise 3.1s wobble angles and 1s delay, badge static, separate spinner and zero notification hidden. Quarantine request SHA daa116c7ce664236315f37747f86cb30b5d6f4dd, digest 722c30ee5b98e940c78b32dfcdf7792fef168c71bda36d3d8885983811df2144. GitHub published only src/admin/admin.css to private preview commit 2a65702b67f8bc79b712f7835bc94f3fa55f26cd. Private staging GitHub run 47748004645 succeeded, trusted status alpha-v2/mike-private-staging passed, Cloudflare site Worker version 740710ae-c781-4fed-8b02-78c8a0c32f8c. Cloudflare workflow alpha-v2-activation-916-v1 completed output verified matching SHA. Supabase dynamic_tasks 916 status verified, lease null, receipt matches all. Existing zero-attention conditional and spinner verified present. Production Netlify deploy 6b00e538bb927938de80a8ce unchanged. Additional spending authorized $0. Real iPhone review of new animation pending user observation.

Future broad capability is NOT active within this signed Mike grant. General candidate and synthetic fifth-client page demo separately developed and tested on dev/alpha-v2-general-preview-foundation, GitHub draft PR 11 against QA, no broad signature, no cross-client deployment, no private fifth-client Worker. Reference catalog metadata pinned to all four existing preview commits. General builder still needs separate owner-signed scope, AI generation wiring, isolated browser acceptance and secure preview publisher, unattended least-privilege registration.
