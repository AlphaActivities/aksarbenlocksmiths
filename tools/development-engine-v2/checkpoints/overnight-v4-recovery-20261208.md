# Alpha V2 overnight 0800 v4 recovery, December 8 2026

Status: engineering review, signed execution still disabled. Do not treat any proof below as a completion of assignment 8018.

## Changes actually deployed and verified

* Private staging PR 18 merged to `preview/cloudflare` at `94ec26a7f0536afd42c9a94df73162225de783b5`.
* GitHub staging deploy and receipt workflow `48203488900` passed, including the new fail-closed `preview/cloudflare/visual-assets-service.test.mjs` build gate.
* Cloudflare `aksarben-admin-review` deployed 100% version `85c2897e-33e2-40ca-900c-b820b4cdaa9c`, deployment `76636d6f-4904-42b2-974e-61d149da923e`.
* Cloudflare Access 302 protection verified, production unchanged. Original CSS file blob unchanged on baseline.
* Private staging read proof Worker `alpha-v2-0800-v4-service-proof` has no public or preview URL, no credentials and exactly one named service binding: `ALPHA_VISUAL_ASSETS` to `aksarben-admin-review` entrypoint `PrivateVisualAssets`. Workflow `alpha-v2-0800-v4-asset-proof-checked`, instance `alpha-v2-0800-v4-live-service-proof-v2` completed successfully and read the real staging HTML, one stylesheet and one JS asset; confirmed exact version, rejected CRM paths and stale version. The initial v1 proof had input-shape issues and is not completion evidence.
* The service proof verifies live private assets, NOT a changed CSS border, browser screenshot, candidate acceptance, task execution or database receipt.

## Independent signer

* New signer PR 18 merged main commit `1ea0d379c0e58b24c7ad69ae848671a9d1ea04ea`. The existing v3 signer and Ed25519 key are not altered.
* New protected workflow `.github/workflows/protected-overnight-v4-signing.yml`; request `policies/overnight/0800.reissue-1.request.json`. Uses GitHub `alpha-v2-signing` owner approval and refuses to touch the key without it.
* V4 grant ID `mike-overnight-0800-reissue-1`, references previous `mike-overnight-0800`, only batch 0800 assignment 8018, only `src/admin/admin.css`, private synthetic visual method and $0/no production/no customer data writes.
* Exact new manifest digest calculated read-only in Alpha Dev: `78851cb53b64ae7093ffbac11a244028621caea358011f0b9e5f22992485e5b9`. This is pinned in the v4 signer request and v4 readback.
* Source commit `94ec26a7f0536afd42c9a94df73162225de783b5` and source Worker version `85c2897e-33e2-40ca-900c-b820b4cdaa9c` are baseline pins. A successful 8018 staging improvement MUST produce a DIFFERENT commit and Worker version and prove both.
* V4 signer review CI passed in run `48205618796`. No signing workflow dispatched, no grant signed, no protected owner action requested yet.
* Existing request window ends `2026-12-09T18:00:00Z`, expiry `2026-12-11T01:30:00Z`. Do not sign or execute outside the window. Renew bounded request through protected review if necessary.

## Executor engineering, review only

* Engineering branch `review/alpha-v2-overnight-capacity-1000` (draft PR 17, based on draft PR 16) now exports the restricted service verifier and separate v4 signature readback.
* Added `trusted-runtime/overnight-0800-v4-verifier.mjs` with independently pinned Ed25519 fingerprint, new signer publication commit readback, fresh revocation ledger, exact source/version/digest, date/window and scope checks.
* Added `trusted-runtime/overnight-0800-service-evidence.mjs` to validate the NEW synthetic service-bound cropped border evidence separately from legacy v3 owner-cookie evidence. Requires 5px stripes across 390, 820 and 1440 widths and preserved colors; requires final staging commit and Worker version DIFFERENT from signed baseline; no customer data.
* Added tests and CI `.github/workflows/alpha-v2-v4-executor-review.yml`; latest verified full test run `48207261354` succeeded.
* The private browser Workflow and exact candidate reader are NOT ready to claim assignment 8018. `trusted-runtime/overnight-0800-service-verifier.mjs` deliberately fails closed rather than reusing old v3 browser acceptance. It is NOT currently deployed to the protected `alpha-v2-trusted-runner`.
* New unsigned/dormant registration review JSON `tools/development-engine-v2/requests/overnight-0800-v4-registration.review.json` pins new manifest, CSS edit, verification method and safe policy. It is not a signed or installed database registration. The old registered 0800 grant and manifest must be preserved in the audit history when eventually replaced; do not overwrite without an immutable revision record.

## Still required before real completion

1. Develop and independently validate a v4 candidate acceptance receipt against the new manifest and staging source, not the old v3 pins.
2. Wire a restricted browser launcher with genuine Cloudflare Browser Run free capacity and exact private staging service binding, plus independent GitHub deployment version readback. Do not overwrite the trusted runner's existing secrets/bindings.
3. Implement v4 claim and v4 completion SQL with signed authorization, lease/revision locks and independent visual receipt, ensuring previous registration history is preserved and the dormant activation constraint is not bypassed. Test rejection of invalid completion on disabled 8018.
4. Review and deploy private runner changes without exposing HTTP routes or customer data.
5. Only after those gates and an in-window protected owner grant approval, register the exact new manifest and independently claimed task, execute CSS edit autonomously, deploy staging only, verify visual 5px and record permanent Supabase receipt.
6. Confirm Command Center owner-only status reports 1 verified, then test safe independent task retry and gradually scaled batches up to 1,000 (simulation is not live capacity verification).

## Last verified persistent database state

Alpha Dev Supabase project `zkmpjxqalntloinlaxmh`: `engine_v2.overnight_checkpoints` batch 0800 enabled=false, revision=0; `overnight_tasks` assignment 8018 queued, attempts=0, receipt=null; old approval commit `bd0a41001e20133e9f1274b17ccbc6848ab29873`; old digest `940b7695ffa0d1ce3bc83b451035c8a34292b92d38e8889683dbee7309c705d7`. Its original activation lock remains in place.

## Hard constraints

Private staging only, zero new paid services, no production or customer-data mutations, no owner credentials, no public executor route, no unsigned acceptance, no bypass of protected signing or approval, no green completed status without actual permanent verified receipt.
