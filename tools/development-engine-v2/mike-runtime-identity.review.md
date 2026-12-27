# Mike runtime identity and origin review (draft only)

This is a proposed five-port layout, not a provisioning script or activation path.
Three existing strict capacity interfaces (telemetry, reservation, accounting)
and two distinct pilot ledger interfaces (debit, attestation) each require their
own login and separate NOLOGIN role. Pilot schema is NOT installed in Alpha Dev.
A unique login per port grants SET only to its paired group, no ADMIN or INHERIT.
Every operation must prove session_user and current_user in the same transaction
after the static SET LOCAL ROLE, never assume session state survives pooling.
The current strict RPC guards check current_user; a distinct login cannot use
those functions until the scoped role switch. Use fixed parameterized RPCs
through a private trusted boundary, never expose a generic SQL executor.

2026-12-27 UTC: live catalog read only, not a login test: current three restricted
roles have exact expected private routine counts 1/3/2, no accessible non-system
tables in schemas they can use. PUBLIC schema USAGE and database TEMP are present
for all three. TEMP remains a resource risk even when all business tables deny
access; role-specific REVOKE does not negate PUBLIC. Do not revoke database-wide
PUBLIC TEMP on shared Alpha Dev or modify existing ACLs. Disposable CI alone
demonstrates the change and proves the original permission exists. Other
arbitrary SQL (e.g. mutable session timeout) remains unbounded; neither role
connection limit nor Hyperdrive soft origin limit is a deterministic hard cap.
Consequently do not hand raw credentials to an untrusted execution component.
Require a fixed RPC-only mediated transport with independently enforced admission
and resource caps before provisioning/activation. No proposal to weaken the strict
capacity gate, replay the installation receipt, or issue an execution grant.

Cloudflare read-only exact version 6160e75f-225a-4690-ae30-0b5c88e61a6e readback:
29 existing bindings; three existing direct Alpha Dev Hyperdrive IDs are pinned
in the review module, all caching disabled, all soft origin limits 5. Each
existing origin is a distinct login. Preserve every existing binding and
configuration, including secret values, which are never read or copied into code.
The five proposed origin records require unique IDs, direct exact Alpha Dev host,
5432, exact login, postgres database, cache disabled, verified hostname TLS
(verify-full with trusted CA), soft limit 5; not actual provider configuration.
No new login or Hyperdrive configuration has been created. Real role/readback
and SQL capabilities require independently authorized integration; current
metadata checks cannot prove password separation or underlying physical origin.
The fixture password values are intentionally synthetic, never use them outside
the disposable CI service. Actual secrets may only flow via authorized secret
manager/provisioning interface; never PR, Docs, logs, source, or chat. A future
reviewed revoke switches individual login to NOLOGIN, invalidates its credentials
and confirms pool and preexisting connections closed; no live revocation here.

Sources:
- https://supabase.com/docs/guides/database/postgres/roles
- https://www.postgresql.org/docs/17/sql-grant.html
- https://www.postgresql.org/docs/17/sql-createrole.html
- https://developers.cloudflare.com/hyperdrive/examples/connect-to-postgres/postgres-database-providers/supabase/
- https://developers.cloudflare.com/hyperdrive/concepts/connection-pooling/

No billing access, plan entitlement proof, provider enforcement proof, fresh
baseline, assignment completion, approved live credential change, deploy, or
production change. Standing owner policy v2 is unchanged and does not confer
execution approval. Preserve PR37/38/39/40 exact heads.
