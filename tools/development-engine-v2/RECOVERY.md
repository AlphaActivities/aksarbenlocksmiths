# Alpha V2 Batch 001 recovery

Observed November 29, 2026, 11:39 AM Omaha time.

- Latest implementation recovered: `913e6cfc1e3b63f2adfb0ac3e8f5cd98bfd8440b`. Latest independently confirmed executor acceptance: run `46289068680` at implementation `8c1d8c5776952a160f3dd2ecfccdd21011c9785d`.
- Trusted Worker version `6999f34d-29c0-4a62-bcb3-19bbbffd4bd2` is deployed at 100%, deployment `ecb8322f-f5dd-4aa0-b1b8-fa8b49e2939b`. Its workers.dev and preview URLs are disabled. No cron schedules were configured.
- Workflow `alpha-v2-batch001-live`: original instance `batch001-live-20261129` stopped at ruleset verification. The revision-pinned instance `batch001-live-20261129-r2` cleared ruleset verification and stopped at saved acceptance verification before claiming any assignment. A single restart of the same instance reproduced the stop. Error: `Saved acceptance no longer verifiable`.
- Supabase Batch `00100000-0000-4000-8000-000000000001`: assignment 1 verified, with candidate `00dfa1f09a8329a9866d802066fd3d36d59f9dea` and QA run `46285516292`. Assignments 2–10 pending with zero attempts. The verified-results function is `engine_v2.pilot001_verified_results()`.
- Saved assignment 2 envelope `6b5297400ee9162ba2e8e542d68159771c9dd167` has successful GitHub Actions run `46287276099` and matching `github-actions[bot]` status. The public run metadata matches the commit, workflow path, repository, branch and event verified by the adapter.
- Mike staging remains on version `272e68c6-d57f-4727-80f6-7aed3e10bf2b`. The staging branch head is `571f167bce75dd851b918c5061029f663864f002`.

Next action: instrument the Worker-side evidence reader to distinguish temporary HTTP responses, missing matching status, and rejected run metadata. The current preflight collapses pending and failed evidence into the same error. Test against the exact saved assignment 2 envelope and retain all ruleset and candidate/run verification. Confirm no live instance or queue claim before retrying. An owner sign-in is unnecessary for the observed blocker. No GitHub App permission changes are indicated.

## Live Cloudflare evidence, November 29, 2026

Read-only Workflow instance `batch001-acceptance-probe-20261129` completed without claiming a task using trusted Worker version `12dca94a-fad6-46b6-b1fe-d60250b1c9b0` (deployment `7c80abee-08ef-49ad-8b9d-4449a0dcf282`). Both GitHub public REST endpoints (commit statuses and Actions run) returned HTTP 403 with `x-ratelimit-remaining: 0` from Cloudflare. The adapter returned pending before performing metadata checks. The exact saved receipt was recovered: request SHA `6b5297400ee9162ba2e8e542d68159771c9dd167`, base `00dfa1f09a8329a9866d802066fd3d36d59f9dea`, digest `0c48b07ed6c8ba6c77061f79758088c96a3055671bb79f2cdf3ead3e19b287ea`, run `46287276099`. Before the probe both prior instances were errored and the live verified-results query returned position 1 only. Next step is to test existing installation access to both evidence endpoints with its current scope.
