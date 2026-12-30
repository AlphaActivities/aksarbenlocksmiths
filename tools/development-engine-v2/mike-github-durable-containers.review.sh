#!/usr/bin/env bash
# Isolated two phase container rehearsal; no live assets, secrets or public files.
set -euo pipefail
test "${MIKE_DISPOSABLE_CHROMIUM:-}" = yes
test "$(stat -fc %T /sys/fs/cgroup)" = cgroup2fs
test "$(docker info --format '{{.CgroupVersion}}')" = 2
p=tools/development-engine-v2
input="$(mktemp -d)"; chmod 755 "$input"; cid=''; watchdog=''
cleanup(){
 if [[ -n "$watchdog" ]]; then kill "$watchdog" 2>/dev/null || true; wait "$watchdog" 2>/dev/null || true; fi
 if [[ -n "$cid" ]]; then docker rm -f "$cid" >/dev/null 2>&1 || true; fi
 rm -rf "$input"
}
trap cleanup EXIT
# Install repo-locked dependencies before isolation; no scripts or secrets.
npm ci --ignore-scripts --no-audit --no-fund >/dev/null
test "$(node -p "require('./node_modules/playwright/package.json').version")" = 1.56.1
test "$(node -p "require('./node_modules/playwright-core/package.json').version")" = 1.56.1
mkdir "$input/node_modules"
cp -a node_modules/playwright node_modules/playwright-core "$input/node_modules/"
cp "$p/phased-capture-review/phases/capture-one-phase.review.mjs" "$p/mike-png-pixels.review.mjs" "$input/"
git fetch --no-tags --depth=1 origin 5881856e33b53e849c36d0ba1b9c598ed49f4388 d39a24009d420f00e1d9bc6b0715f4a326a32069
git show 5881856e33b53e849c36d0ba1b9c598ed49f4388:src/admin/admin.css > "$input/before.css"
git show d39a24009d420f00e1d9bc6b0715f4a326a32069:src/admin/admin.css > "$input/after.css"
( cd "$input"; printf '%s\n' 'e4b40f1e682ff58a1e8e56934fe84f78bb48739491c042910b9f38604fb12ec7  before.css' 'd69b755fccd305fc68ecef27457aebf7e217dfd412b950ef2f1fc33eeecad8d9  after.css' | sha256sum -c - )
# Official Playwright v1.56.1 profile at exact source commit; never use unconfined.
curl --fail --silent --show-error --location --proto '=https' --max-time 30 -o "$input/seccomp.json" https://raw.githubusercontent.com/microsoft/playwright/54c711571a37de525377e6f3d3608c3e029b1829/utils/docker/seccomp_profile.json
printf '%s  %s\n' cc3e61cabda6bbc1e53e54d27ba4d55a9d3be829b6dd1a596f4a7b31b1cc7849 "$input/seccomp.json" | sha256sum -c -
# Chromium 141 drops filesystem access using chroot inside its own user namespace.
# The upstream profile conditions chroot on the container capability set, so
# cap-drop ALL blocks that call even inside the nested namespace. Permit only
# the syscall; kernel capability checks still apply. No host capabilities added.
python3 - "$input/seccomp.json" "$input/seccomp-nested.json" <<'PY'
import json, sys
with open(sys.argv[1]) as src: profile = json.load(src)
assert profile['defaultAction'] == 'SCMP_ACT_ERRNO'
rules = [r for r in profile['syscalls'] if 'chroot' in r['names']]
assert len(rules) == 1 and rules[0]['names'] == ['chroot']
assert rules[0]['action'] == 'SCMP_ACT_ALLOW' and rules[0]['includes'] == {'caps': ['CAP_SYS_CHROOT']}
assert not rules[0]['args'] and not rules[0]['excludes']
profile['syscalls'].append({'names':['chroot'],'action':'SCMP_ACT_ALLOW','args':[]})
with open(sys.argv[2], 'w') as dst: json.dump(profile, dst)
PY
pinned_registry_ref='mcr.microsoft.com/playwright@sha256:f1e7e01021efd65dd1a2c56064be399f3e4de00fd021ac561325f2bfbb2b837a'
docker pull "$pinned_registry_ref" >/dev/null
image="$(docker image inspect "$pinned_registry_ref" --format '{{.Id}}')"
# Observe the actual immutable registry reference for subsequent protected
# review; this is not an approved live registry pin.
registry_ref="$(docker image inspect "$pinned_registry_ref" --format '{{range .RepoDigests}}{{println .}}{{end}}' | grep -E '^mcr\.microsoft\.com/playwright@sha256:[a-f0-9]{64}$')"
[[ "$registry_ref" =~ ^mcr\.microsoft\.com/playwright@sha256:[a-f0-9]{64}$ ]]
test "$registry_ref" = "$pinned_registry_ref"
test "$(docker image inspect "$registry_ref" --format '{{.Id}}')" = "$image"
echo "Observed fixture registry reference: $registry_ref"
[[ "$image" =~ ^sha256:[0-9a-f]{64}$ ]]
quarantine="$(mktemp -d)"; chmod 700 "$quarantine"
trap 'cleanup; rm -rf "$quarantine"' EXIT
mkdir -m 700 "$quarantine/before" "$quarantine/after"
mkdir -p "$input/assets/admin" "$input/assets/assets"
# Reuse the original synthetic DOM and pin exact CSS source for each phase.
python3 - "$p/mike-github-chromium-fixture.review.mjs" "$input/assets/admin/index.html" <<'PY'
import sys
from pathlib import Path
# Explicit fixture markup, never a deployed application or real customer data.
html='<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/assets/admin.css"></head><body><div class="c1-workspace"><main><h1>Synthetic browser fixture</h1>'
for i,g in enumerate(['urgent','due','scheduled']):
 html+=f'<section class="c1-queue-group c1-queue-{g}"><h2 class="c1-queue-heading">Fixture {i+1} <span class="c1-queue-count">1</span></h2><article class="c1-card">Synthetic fixture</article></section>'
Path(sys.argv[2]).write_text(html+'</main></div></body></html>')
PY
# Prepare all dependencies and source pins before opening the disposable ledger.
node "$p/phased-capture-review/durable-container-route.review.mjs" "$input" "$quarantine" "$image"

