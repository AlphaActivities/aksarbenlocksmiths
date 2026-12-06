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
3. Publish signed standing entry and revocation ledger in independently controlled protected source; pin public verification key. Signing alone does not activate anything.
4. Wire trusted Worker to fresh protected signed grant, revocation ledger and immutable batch from the dedicated registration port. Do not allow caller-provided approval, public URLs, or an unsigned fallback.
5. Provision a separate dedicated standing authorizer database identity and deploy additive function after disposable SQL tests; existing runner must retain no registration privilege.
6. Verify private Cloudflare Workflow API dispatch uses existing instance ID convention, idempotent manifest hash, strict registration and no public Worker route.
7. Extend private staging publisher from legacy 011/902 Settings.tsx-only exception to signed standing allowlist with independent tests and protected staging branch preflight. Never touch Netlify production.
8. Add explicit visual browser acceptance on 390,820,1440 widths for bell, badge, reduced motion and no overlap; existing browser fixture proves functionality, not necessarily appearance.
9. Execute actual Batch 911 through this delegated pathway and physically inspect it on iPhone.
10. Only then describe routine private staging as fully automatic. Record durable Supabase and Cloudflare receipts for each run.

## Baseline evidence
- Prior synthetic Batch 910: Cloudflare instance alpha-v2-activation-910-v1 complete, GitHub acceptance run 47609980366 and matching engine_v2.dynamic_tasks durable receipt, synthetic only.
- New policy tests: GitHub Actions runs 47676121504, 47676182332 and 47676367126 successful, subsequent revisions must be checked afresh.
- Signer tests: GitHub Actions run 47676247576 successful.
- Database provisioner: proposed in branch only, pending final disposable test and explicit activation validation.
- Production Netlify Mike site: ready deployment verified by read-only connector.
- Cloudflare alpha-v2-trusted-runner bindings include AI, ALPHA_V2_QUEUE, GITHUB_APP_ID, protected GITHUB_APP_PRIVATE_KEY, WORKERS_FREE_CONFIRMED. No standing verification public-key binding exists as of this checkpoint.
 
## Spending and release
Authorized additional spend: $0
Client production changes: none
Signer key rotation: none
Client release: none
Standing authorization activated: no
