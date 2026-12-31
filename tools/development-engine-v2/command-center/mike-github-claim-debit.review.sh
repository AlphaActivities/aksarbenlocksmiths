#!/usr/bin/env bash
set -euo pipefail
p=tools/development-engine-v2/command-center
export PGHOST=localhost PGUSER=postgres PGDATABASE=postgres
# Both values are disposable service fixture passwords, not secrets.
export PGPASSFILE="$(mktemp)"
trap 'rm -f "$PGPASSFILE"' EXIT
chmod 600 "$PGPASSFILE"
printf '%s\n' 'localhost:5432:postgres:postgres:fixture' 'localhost:5432:postgres:mike_github_intake_fixture:disposable-github-intake-only' > "$PGPASSFILE"
PGOPTIONS='-c mike.pilot_disposable_fixture=yes' psql -v ON_ERROR_STOP=1 -f "$p/mike-bounded-pilot-ledger.review.sql"
if PGOPTIONS='' psql -v ON_ERROR_STOP=1 -f "$p/mike-github-claim-debit.review.sql" >/tmp/gh-claim-guard.log 2>&1; then exit 1; fi
grep 'disposable github claim fixture required' /tmp/gh-claim-guard.log
PGOPTIONS='-c mike.github_claim_disposable_fixture=yes' psql -v ON_ERROR_STOP=1 -f "$p/mike-github-claim-debit.review.sql"
psql -v ON_ERROR_STOP=1 -f "$p/mike-github-claim-debit.review.test.sql"
sql="SELECT engine_v2_mike_github_claim_fixture.claim_and_debit(1,repeat('a',64),repeat('b',64),repeat('c',64),repeat('e',64),repeat('f',64),'123','456',repeat('1',64));"
PGUSER=mike_github_intake_fixture psql -Atq -v ON_ERROR_STOP=1 -c "$sql" >/tmp/claim-a & a=$!
PGUSER=mike_github_intake_fixture psql -Atq -v ON_ERROR_STOP=1 -c "$sql" >/tmp/claim-b & b=$!
wait "$a"; wait "$b"
test "$(cat /tmp/claim-a /tmp/claim-b | sort | tr -d '\n')" = ft
test "$(psql -Atq -c 'SELECT count(*) FROM engine_v2_mike_github_claim_fixture.claim')" = 1
test "$(psql -Atq -c 'SELECT count(*) FROM engine_v2_mike_pilot_review.debit WHERE outcome IS NULL')" = 1
test "$(PGUSER=mike_github_intake_fixture psql -Atq -v ON_ERROR_STOP=1 -c "${sql/repeat(\'1\',64)/repeat(\'2\',64)}")" = f
# Revoke a later slot; it must remain denied after independent reconnection.
psql -v ON_ERROR_STOP=1 -c "UPDATE engine_v2_mike_github_claim_fixture.slot_plan SET revoked=true WHERE slot=2"
test "$(PGUSER=mike_github_intake_fixture psql -Atq -c "SELECT engine_v2_mike_github_claim_fixture.claim_and_debit(2,repeat('a',64),repeat('b',64),repeat('d',64),repeat('e',64),repeat('f',64),'123','457',repeat('3',64))")" = f
echo 'PASS: concurrent atomic claim/debit, persistent hold, replay and revocation denial'
