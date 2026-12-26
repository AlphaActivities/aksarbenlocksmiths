# Dormant Mike capacity schema, review only

The existing restricted SQL fixture has four NOLOGIN roles (one owner and three operator roles), not three total; it uses a synthetic source pin. Do not apply the fixture to Alpha Dev. This candidate creates the separate schema with no source pin, no batch, no live login membership, and enabled=false. No operator-facing enable function is provided. No assignment execution, signing, publication, Cloudflare change, deployment, or billable upgrade is part of this review.

Read-only Alpha Dev catalog: PostgreSQL 17.12, current principal postgres, CREATEROLE=true, SUPERUSER=false, database CREATE=true; zero exact role conflicts and zero exact schema conflicts at inspection. Recheck immediately before any independently approved application. PostgreSQL 16+ makes the creator an ADMIN-only member of roles it creates; this is a trusted database administrator, not an operator grant. The bootstrap temporarily grants SET of the NOLOGIN owner role for ownership setup then revokes SET. The SQL fails atomically on unexpected SET/inherited or external memberships. CI uses a non-superuser CREATEROLE login on disposable PostgreSQL 17. No runtime credentials or memberships are provisioned.

Retirement: after separate authorization, the owner-only retire() routine can serialize against all mutations and disable new publish/reserve/resume even with a current batch. It retains pin, measured batches, held reservations and terminal receipts. Settlement remains blocked without fresh coverage. It does not terminate already-running external jobs; external switches must stay off separately. No rollback drops tables, objects, storage policies, or evidence. This retirement is irreversible through the runtime interface, not against a trusted database administrator with DDL rights.

Activation remains a separate future migration and review: reconcile real provider meters for all five resources, pin exact adapter/evidence, verify source SHA and target, prove isolated role identities and complete account-wide coverage, authorize distinct activation, and independently verify catalog grants after installation. The old consumed 8019 storage permit and permanent standing owner policy are not capacity migration or execution authorization.

Provider limitations: Cloudflare browser devtools session list returned zero entries; this is not evidence of daily browser usage or remaining quota. Supabase's storage quota uses GB-hours averaged across the billing period, not an instantaneous bucket byte total. Internal byte caps are engineering guards, not proof of service quota, and no billing permission is requested. Read-only provider sources must support the actual scope, windows, coverage, provenance and freshness; unknown coverage denies launches.

References:
https://www.postgresql.org/docs/17/role-attributes.html
https://www.postgresql.org/docs/17/sql-grant.html
https://supabase.com/docs/guides/platform/manage-your-usage/storage-size
