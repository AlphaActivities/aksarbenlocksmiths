# Dormant GitHub route installation review (Mike 8019 only)

Source base: 690253edd19133492fac25639419c47dc23a1ff7. This candidate reconciles the existing synthetic route reservation SQL to the actual Alpha Dev PostgreSQL 17 restricted migration principal and installed dormant capacity ledger shape. It is not a migration authorization, execution grant, or evidence of live installation.

## Install-only effect
- New schema engine_v2_mike_github_route, three FORCE RLS owner-only tables, eight fixed-path RPCs and four NOLOGIN/NOINHERIT/NOBYPASSRLS roles.
- No login membership, public or authenticated privilege, direct table permission or storage policy change. The migration principal receives temporary SET only and loses SET afterwards; unavoidable role-creator ADMIN-only membership is checked.
- Old capacity ledger must be disabled, unpinned, with exactly one prior receipt and no batch/reservation. Old receipt is **never** reused as authorization. Existing private evidence bucket remains private. Nothing in this source changes either.
- Disabled is a database CHECK, not a flag that a caller can turn on. Reservation and operation tables reject all rows; reserve returns false even to the owner. All other RPCs retain the reviewed atomic operation/claim/observe/consume/settle structure, but no reservation is possible.
- Installer must independently bind the exact target project, source SHA256, reviewed commit, one-use installation permit, expiry and readback; this SQL does not implement or attest that external verification. The checkpoint read is an install prerequisite, not concurrent activation exclusion. All later activation must be separately authorized and must re-read both ledgers.
- Review in disposable PostgreSQL 17 under a non-superuser CREATEROLE principal, with the old ledger represented by its verified checkpoint shape; does not connect to Alpha Dev. The normal PR CI also reruns existing regression jobs at the new head. No candidate upload, runtime login, provider credentials, workflow binding, or execution authorized.

## Remaining connections, deliberately not claimed
1. Source-bound protected installation authorization and exact live install/readback; do not apply this file separately or through a generic SQL console.
2. Provider route planning must bind measured control/OIDC overhead (not only the 42 route operations), inactive candidate version and verified capacity; no zero claims from absent metrics.
3. A separate reviewed activation migration must link the signed route grant, all seven meters and durable reservations; remove the dormant row prohibitions only within that exact authorized scope. The live receiver/storage policy must be adapted to the **same** route ledger, not the older fixture pilot schema. Do not enable legacy capacity or create a competing active ledger.
4. Establish dedicated protected runner and separate disabled installation, inactive candidate upload and one-time 8019 execution grants. Atlas owns the runner bootstrap and candidate request body hash. No main/production changes.
