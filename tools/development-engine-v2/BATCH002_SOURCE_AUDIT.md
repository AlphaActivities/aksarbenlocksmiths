# Batch 002 source audit and executable release gate

This checkpoint is read only with respect to client source and all deployed services. The review manifest in this branch is intentionally NOT executable or independently signed.

## Inspected source

Pinned private preview SHA: d2486b2cd3b26e17419c1e59a21d6b9cbe0398b4, independently verified durable output of Batch 917.

src/admin/Settings.tsx already implements:
* Secure context / PushManager feature detection and notification permission display.
* Current subscription lookup using navigator.serviceWorker.getRegistration("/admin/") and devices/current lookup.
* User gesture permission request.
* Service worker readiness timeout via Promise.race.
* Existing subscription reuse or VAPID key mismatch replacement.
* Registered device display, send test, result confirmation, delete device, local sounds and preference save.

src/admin/Notifications.tsx already implements notification filters, a server notification fetch, refresh, and explicit separation between notification history and active attention counts.

src/admin/Entrance.tsx is an introductory animation. It is not a notification registration or push delivery implementation.

## Consequences for Batch 002

Assignment 011 must begin by testing actual existing service worker readiness recovery instead of assuming the feature is absent. The first responsible action may be verification with no edit.

Assignments 012, 016, 017 and 018 should evaluate existing Settings.tsx behavior first, then trace backend endpoints only where verification indicates gaps.

Assignment 013 cannot be truthfully marked verified from a synthetic browser run alone. Real background push delivery must be confirmed by an enrolled test device and durable receipt.

Assignments 014 and 015 require inspecting the authoritative attention count and badge update path, not changing launch screen CSS by assumption.

Assignment 019 must remain read only for Missy and Juan. No changes to their repositories.

Assignment 020 must independently verify actual evidence, and may have no code edits.

## Proven authorization mismatch

The existing requireBatch002ReleaseReady requires ten distinct assignment IDs starting with 011, ordered dependencies, and exactly one bounded approved patch or anchor plan for every assignment. It does NOT support pure verification tasks.

The existing engine_v2.standing_preview_register(text,jsonb) rejects more than two tasks; its accepted paths are src/admin/Entrance.tsx and src/admin/admin.css.

The standing signer policy shares the narrow two file scope. It cannot approve Settings.tsx or broader notification services.

The live Cloudflare executor remains healthy in the sense that Batch 917 completed, but a ten task Batch 002 cannot be signed, registered and run with those older scoped authorizations. Separate independent review of a precise ten task approval plus source specific execution policy is necessary. Do not reuse the standing permission outside its signed scope or self sign.

## Preservation rules

No production deployment, customer data writes, spending, fabricated edits, inferred push delivery, signer key rotation, or arbitrary database privilege elevation.

No Batch 002 database registration, Cloudflare Workflow dispatch, or iPhone refresh success claim until authorization and executable scope are genuinely established.
