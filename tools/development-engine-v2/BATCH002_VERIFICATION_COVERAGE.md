# Batch 002, evidence coverage and signing checkpoint

The owner authorized Batch 002. This document does not constitute a signature, an executable approved manifest, or an activation.

## Verified before this checkpoint

Independent CI 47816751933 passed 59 tests plus the five recovery scenarios at 390, 820, and 1440 pixel widths. The pinned preview was d2486b2cd3b26e17419c1e59a21d6b9cbe0398b4. The historical synthetic recovery run was 47814107875. The existing private executor remained unchanged.

## What a verification-only suite actually proves

The available suites are notification-healthy, notification-pending-worker, notification-denied, notification-unsupported, notification-push-disabled. They exercise isolated browser fixtures. They are not live iOS push deliveries or field-device test receipts.

## Batch 002 assignment evidence requirements

011: Browser healthy and pending worker suites provide partial evidence, but field-device registration and authorized server confirmation remain independent.

012: Browser fixture cannot prove iPhone session/device persistence across force-close and reopen.

013: Browser fixture cannot prove a real background push arriving on a closed iPhone. Requires a separately observed push delivery and receipt.

014: Browser fixture cannot prove actual application icon badge synchronizes to authoritative unread values 0, 1, 3 and 100+.

015: Browser fixture cannot prove cross-device badge and bell count synchronization against the live authoritative unread data source.

016: Push disabled scenario only partially exercises UI behavior, not full live preference enforcement.

017: Denied, unsupported and pending-worker scenarios provide isolated recovery evidence; physical iOS permission handling requires device testing.

018: Browser fixture cannot prove unique server-side device registration under concurrent refresh and relogin.

019: The recovered harness does not access Missy and Juan. A separate read-only parity audit with source evidence is required.

020: Browser fixture is useful regression evidence only. Full completion additionally needs independent real-mobile evidence, signed receipt and matching Supabase record.

## Execution approval contract

The revised reviewer gate can accept verify-only plans with exactly mode, base and suite, while retaining the ten numbered task identities, dependencies, zero spend and no-production conditions. This is compatibility only, not an independent signature or authorization. No task may be considered complete merely because an unrelated fixture scenario passes. Independently reviewed task-specific acceptance evidence remains required.

## Protected signing

Independent signer approvals/002.json was absent at last inspection. Supabase engine_v2.approval_registry contained no Batch 002 row. The current two-task standing grant does not cover the ten assignments. Do not invent app edits or map unrelated browser scenarios into task acceptance.

## Operational checkpoint

Review branch only. No protected signature obtained, no new Supabase 002 rows, no Cloudflare Batch 002 activation, no Netlify production change. Next: develop real task-specific acceptance plans, independently sign and register, then execute in order with fail-closed receipts.
