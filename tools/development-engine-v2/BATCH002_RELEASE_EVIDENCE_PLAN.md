# Batch 002 real assignment evidence and signing readiness

Owner authorization is present in the conversation. This document is an unsigned engineering review checklist. It is not a signed approval, a new executable manifest, a completed assignment, a live device receipt or a release authorization.

## Current trusted source

The recovered isolated browser baseline is commit `d2486b2cd3b26e17419c1e59a21d6b9cbe0398b4` in `AlphaActivities/aksarbenlocksmiths`. It already includes notification settings, a bounded service-worker readiness timeout, device registration and visual delivery receipt UI, browser badge updates, the admin service worker, a push dispatcher, and notification inbox SQL. Keep these verified pieces rather than rebuilding them.

Read-only source inspected:

* `src/admin/Settings.tsx`, enrollment, iOS permission request, registration status, device test, visual confirmation, user preferences
* `src/admin/api.ts`, authenticated requests and `updateBadge`
* `public/admin/sw.js`, service worker push, badge, foreground refresh and notificationclick
* `netlify/functions/lib/push.mjs`, provider delivery, preference checks, outbox dedupe and delivery record updates
* `netlify/functions/dispatch-push.mjs`, dispatcher entrypoint
* `preview/cloudflare/push.mjs`, isolated staging push restrictions
* `supabase/migrations/202611210001_notification_inbox.sql`, authoritative attention count and inbox
* `src/admin/Notifications.tsx`, current notification display
* `tests/crm/staging-push.test.mjs`, existing push test coverage

## Ten assignments and actual evidence required

| Assignment | Relevant implementation | Passing evidence that must exist before declaring complete |
| --- | --- | --- |
| 011, register device and recover worker readiness | `Settings.tsx`, `sw.js` | Real authorized device registration, matching server side device record, bounded readiness rejection and retry, browser width checks |
| 012, persist enrollment across iPhone relaunch | `Settings.tsx`, authenticated CRM API and session | Same real device subscription and owner sign in survive closing and reopening installed PWA; no duplicate enrollment |
| 013, deliver real push while PWA closed | `push.mjs`, `dispatch-push.mjs`, `sw.js` | Owner observed alert on actual enrolled iPhone while PWA was closed, matching provider and application delivery receipt; never treat provider acceptance alone as a visual receipt |
| 014, accurate application badge | `sw.js`, `api.ts`, inbox count | Compare OS icon badge and authenticated attention count for 0, 1, 3 and more than 99 on a supported installed device; record unsupported platform separately |
| 015, synchronize badge and bell count | `api.ts`, `Notifications.tsx`, notification inbox SQL | Same authoritative attention count after read, refresh, reconnect and state changes; no made up unread count |
| 016, enforce notification preferences | `Settings.tsx`, `push.mjs`, CRM preference storage | An actual opted out test category is not delivered, an opted in permitted category is delivered, and audit uses only test records |
| 017, recover changed permission | `Settings.tsx`, `sw.js` | On real device, denial and recovery instructions accurately reflect OS state and require explicit user interaction; no bypass |
| 018, avoid duplicate subscriptions and pushes | `Settings.tsx`, CRM device upsert and `push.mjs` | Same device remains one authoritative enrollment after refresh and relogin, one delivery receipt per test outbox/device pair |
| 019, read only parity across Mike, Missy and Juan | Each existing staging repository and UI | Dated read only screen and source comparison, with no changes to Missy or Juan, and a precise list of Mike gaps |
| 020, final independent regression and archive | GitHub signed acceptance, staging, Supabase `engine_v2` | Approved source SHA, signed review entry, independently passing browser and physical iPhone evidence, matching immutable GitHub run and durable Supabase receipt |

## Approval prerequisites

The preflight file `tools/development-engine-v2/requests/batch002-authorization-preflight.json` on branch `review/batch002-authorized-preflight` documents all ten tasks but has no executable plans. Build an individually reviewed `approved-edits` or `scoped-ai-anchor` plan for each real assignment. Do not use a `verify-only` browser fixture as a substitute. Freeze one exact trusted manifest commit and have the existing independent signer sign that immutable commit using the original protected environment and Ed25519 key, preserving fingerprint `5bfdd281d8f1eefb0431ac10db3c0a27ffaaa991bf20853a0e62ecae179865aa`.

The independent repository must contain a valid signed `approvals/002.json` entry before any verification-only GitHub workflow authorizes Batch 002. Supabase `engine_v2.approval_registry` must then map Batch 002 to the same immutable approved commit. Existing real task database rows are created only through the authorized queue path and never fabricated manually.

## Release boundaries

No production modification, no real customer data writes, no extra spend, preserve the 13 private Worker bindings, retain current Netlify production. Real physical iPhone proof must be supplied by an authorized enrolled owner device. If device evidence is unavailable, report pending and preserve all verified browser results, do not claim full acceptance.

## Last observed state

The protected Batch 002 signature was absent, `engine_v2.approval_registry`, `dynamic_batches` and `dynamic_tasks` had no Batch 002 rows, and Cloudflare had no Batch 002 activation instance. Review branch only, no signed release.

## Engineering scope blocker discovered in source

The existing autonomous edit contract in `tools/development-engine-v2/batch-001-executor.mjs` currently permits changes only to `src/admin/Settings.tsx`, `src/admin/Entrance.tsx` and `src/admin/admin.css`. Its scoped patch, anchored AI and multifile proposal validators use that same hardcoded three-file allowance. The real Batch 002 objectives require additional source such as `public/admin/sw.js`, `src/admin/api.ts`, `netlify/functions/lib/push.mjs` and `netlify/functions/crm.mjs`. The current runtime therefore cannot deliver all ten real objectives merely by supplying a signed manifest.

Independently review a Batch 002 specific path policy covering only each actual assignment's required files. Preserve the existing three-file limits for all earlier batches and standing approvals. Validate source anchors, quarantine publication, independent CI and release guards with the expanded policy before allowing any backend or service worker edits. A policy change must never mean permission to deploy production or write real customer data.

Assignments 019 and 020 are principally read-only audit and final evidence tasks. Their acceptance route must verify signed, task-specific audit and real device results without inventing file changes or accepting unrelated browser fixtures. The present release gate deliberately refuses to substitute a generic fixture for completion. This is an engineering design blocker, not a missing signature alone.

## Scope enforcement implementation checkpoint

The reviewed quarantine branch now contains `tools/development-engine-v2/batch002-path-policy.mjs` with an exact position-specific allowlist for the ten assignments. It retains legacy permission behavior for all other batch IDs and refuses any Batch 002 manifest that permits spending, production or customer data writes. This policy is enforced in approved exact edits, scoped AI anchors, scoped multi targets, deterministic candidate construction, and the GitHub dynamic acceptance envelope. The durable executor refuses the synthetic fallback for Batch 002. A standalone regression suite tests denied file writes, the allowed push and API file list, older batch compatibility, duplicate paths, and unsigned approval attempts.

This is enforcement preparation only. The actual release remains unavailable because the current full Batch 002 task gate has not yet acquired independently reviewed evidence-only audit/acceptance modes for assignments 019 and 020, and because the real manifest has no executable plans. The existing GitHub browser workflow still only exercises a pinned isolated browser baseline and does not prove new backend or iPhone behavior. Do not sign or execute until independent acceptance covers each real change and physical device evidence is available.

On commit 315349a342cdc40724a8cf43fe510a8c1187f418, new extended contract tests initially exposed four old synthetic fixtures using the real 002 batch ID. Those tests were corrected to distinguish legacy fixture checks from real 002 task scope. CI run 47891623494 passed the contract and identity verification stages when last checked; final browser verdict should be independently confirmed before reporting completed.

## Restricted path policy verified

The full expanded GitHub review run 47891623494 completed successfully with 172 passing contract tests, zero failures and all 15 isolated browser scenarios at widths 390, 820 and 1440. The new policy implementation was tested through approved edit plans, AI anchor and multi-file validators, dynamic candidate construction and independent GitHub envelope checks. Batch 001 and other prior batches retain their original edit permissions. Position 019 and 020 have no executable code paths in this policy and still need a separately reviewed audit evidence mode before authorization.

The new policy changes are confined to the review branch. The private deployed Cloudflare Worker and Netlify site were not updated. Physical iPhone acceptance and protected independent signer approval are still missing. No Supabase Batch 002 registration is permitted until signing and objective-specific proofs are complete.

## December 7 independent audit route checkpoint

Built an evidence-only approval plan validator for assignments 019 and 020, with exact position, source commit, report SHA256 digest and specified evidence requirements. Implemented a Cloudflare Workflow compatible durable audit assignment path that verifies independently signed receipts and separately fetched immutable evidence before writing a completion record. Assignment 020 also requires explicit observed physical iPhone, owner attestation, matching Supabase receipt and independently verified GitHub evidence, with fail closed tests for missing pieces. No code edit or staging publication port is available from this audit route.

GitHub isolated CI run 47892962873 PASSED 181/181 contract tests and all 15 responsive browser fixtures. The audit workflow now admits the explicitly signed plan shape in review code, but its live audit ports deliberately reject with `Protected independent audit reader not configured` until a separately reviewed authenticated evidence adapter exists. This is an important release boundary: the unit tests use dependency injected fixture signatures and do not mean a real signature has been issued. No Batch 002 production or private Worker activation occurred.

Do not authorize or record positions 019 and 020 until the real independent signer and evidence registry are integrated, receipt provenance is independently checked, and physical device evidence has been collected. The earlier eight assignments still need independently reviewed executable plans and task-specific acceptance that proves their actual behavior.
