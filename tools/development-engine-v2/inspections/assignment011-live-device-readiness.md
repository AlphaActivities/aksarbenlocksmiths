# Assignment 011, real device readiness inspection

Inspection date: 2026-12-05 (America/Chicago)

## Grounded evidence

1. The authoritative approved assignment 011 is `tools/development-engine-v2/requests/assignment011-approval.json`, with objective to recover when `navigator.serviceWorker.ready` never resolves, restricted to `src/admin/Settings.tsx`. Acceptance requires healthy and pending-worker browser checks at 390, 820, 1440 pixels and recovery within 12 seconds without device registration.
2. Alpha Dev Supabase `engine_v2.dynamic_batches` contains exact assignment 011 objective and acceptance. `engine_v2.dynamic_tasks` reports 011 position 1 `verified`, receipt run `47460890074`, lease released. This confirms the isolated recorded acceptance, not physical-device remediation or a production deployment.
3. Repository `assignment011-repair-acceptance.mjs` covers healthy, denied, unsupported, push-disabled, and pending-worker scenarios with synthetic worker and push endpoint. The pending-worker case expects the Registering button to recover to enabled and to show an actionable status without writing a device registration.
4. The inspected `qa/alpha-v2-flexible-intake` version of `src/admin/Settings.tsx` uses `await navigator.serviceWorker.ready` with no apparent bound timeout in its enrollment handler. This branch snapshot is not evidence that the separately tested candidate has or has not been promoted elsewhere.
5. Mike's existing draft GitHub PR 4 states physical iPhone Safari / Home Screen and Android Chrome / installed PWA acceptance and hosted staging with synthetic backend remain unverified, with notification taps, badges, sounds, haptics and session recovery among the gates.
6. Alpha Dev Supabase had no `dynamic_batches` record for Batch 002 in the read-only query. `batch002-release-gate.test.mjs` contains synthetic placeholder ten-task fixtures; those are tests, not authorization or exact real client requirements.
7. The Netlify Mike project reported published deploy `6b00e538bb927938de80a8ce` ready at inspection. No deployment was requested.
8. Reusable intake draft preparation (`assignment-intake-draft.mjs`) accepts only client `mike`, one to 300 positions and exact approved edits, with policies forbidding production changes, paid spending and customer data writes. It cannot authorize an assignment by itself.
9. Previous isolated synthetic 910 successfully validated signed approval, autonomous execution, GitHub browser acceptance and matching Supabase receipt. Do not rerun it as if real device validation.

## What remains unknown

* Exact affected physical iPhone model and iOS version, installed PWA/Home Screen context, notification permission, current subscription, device registration state and reliable user-visible reproduction steps for the live issue.
* Whether assignment 011's verified isolated candidate was ever shipped to the specific private staging or physical-device environment, and which commit the user's affected device is actually running.
* Whether the current live symptom is service worker readiness hanging, a permission denial, an obsolete subscription/VAPID key, a provider delivery issue, missing background notification, badge refresh or another symptom. These must not be conflated.
* Whether iPhone installed-PWA reproduction still occurs after upgrading the relevant deployment. No real push or live customer database tests are authorized.

## Prepared verification matrix, no customer data

1. Device contexts: iPhone Safari browser, installed Home Screen app, Android Chrome and installed PWA as available. Treat unsupported browser registration separately from app registration.
2. On device, record browser permission, service worker availability/readiness, registration button enabled state, outcome after at most 12 seconds and whether a second attempt becomes possible. Do not copy raw endpoint/subscription secrets or customer records.
3. In isolated browser fixture, run healthy, pending-worker, denied, unsupported and push-disabled scenarios at widths 390, 820 and 1440. Require no stuck Registering control, no duplicate registration, and no false success when worker readiness fails.
4. For a supported installed PWA, require owner-approved synthetic push test, visible alert, explicit user confirmation, and correct per-device receipt, keeping provider acceptance distinct from confirmed display.
5. Check accessibility, no horizontal overflow, session continuity and correct current-device status. Do not use an automated browser fixture as a substitute for the physical-device signoff.
6. Only after confirming a current authoritative bug and exact source commit should a new draft be prepared with one bounded approved edit, independent protected signing and isolated CI. No live release without separate owner approval.

## Decision

Do not open a new real change authorization or submit to Cloudflare yet. Exact live reproduction and deployed commit are not established, and re-running completed 011 would duplicate verified work. Recommended next technical action is a read-only diff of the actual 011 candidate against affected staging deployment, then an isolated targeted fixture run. Await physical device evidence for any live fix claim. Zero additional spending, no production changes, no signing key changes.
