# Mike account-wide Cloudflare adaptive diagnostics (review only)

The authenticated Cloudflare connector can make a read-only GraphQL query to the exact configured account without billing access. The current account-wide dataset covers Browser Run and REST browser sessions with adaptive sampling. At 2026-12-26 02:22 UTC the exact account returned one session, estimated 0 ms, sample size 1, invalid 99% confidence; Workers invocations returned no groups. The new adapter reproduces that exact query and classifies it as invalid statistical confidence plus missing-not-zero, not as quota availability. Numeric estimates with valid confidence are still statistical, not deterministic upper bounds. Do not sign or publish this diagnostic to the 60-second conservative admission ledger.

Sources:
- https://developers.cloudflare.com/analytics/faq/graphql-api-inconsistent-results/
- https://developers.cloudflare.com/changelog/post/2025-10-01-confidence-intervals/
- https://developers.cloudflare.com/browser-run/limits/
- https://developers.cloudflare.com/browser-run/script/

The trusted review host must supply the pinned account identity and authenticated read-only GraphQL transport. No arbitrary endpoint, billing read, credentials, plan changes, retries, launch or execution output. The actual connector response has been tested with the parser; mock tests establish validation only. No Cloudflare plan read was demonstrated by the entitlement API; it does not show Workers/Browser plan. Owner-confirmed Free remains attestation rather than provider billing verification. A 60-second inactivity timeout is not a guaranteed hard cap on total session lifetime.

The dormant Alpha Dev ledger is installed and disabled (migration 20261226021803). Keeping it fail-closed is mandatory until real complete deterministic conservative account-wide resource evidence exists, or a distinct separately reviewed and owner-approved bounded pilot with enforceable cumulative resource budgets, persistent debits, hard browser duration/closure and explicit shared-service interruption risk handling is implemented. No alternate admission path is implemented by this diagnostic; no runtime bindings or live changes.
