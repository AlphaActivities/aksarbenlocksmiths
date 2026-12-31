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
total_cpu=0; total_wall=0; last_cid=''
for phase in before after; do
 # No candidate code or network; mount only the phase-specific allowlist.
 cp "$input/$phase.css" "$input/assets/assets/admin.css"
 node --input-type=module - "$input" <<'JS'
import {createHash} from 'node:crypto';import {readFileSync,writeFileSync} from 'node:fs';
const dir=process.argv[2],sha=b=>createHash('sha256').update(b).digest('hex');
const manifest=['/admin/index.html','/assets/admin.css'].map(path=>{const bytes=readFileSync(dir+'/assets'+path);return {path,sha256:sha(bytes),length:bytes.length}});
writeFileSync(dir+'/input.json',JSON.stringify({manifest,manifestDigest:sha(JSON.stringify(manifest)),maxBytesEach:700000}));
JS
 started="$(date +%s)"
# Only the allowlisted synthetic source directory is mounted, read-only.
# No workspace, socket, tokens, inherited host environment or writable bind.
cid="$(docker run -d --network none --ipc private --read-only --init --cap-drop ALL \
 --security-opt no-new-privileges --security-opt "seccomp=$input/seccomp-nested.json" --user pwuser \
 --pids-limit 256 --memory 768m --memory-swap 768m --cpus 1 \
 --tmpfs /tmp:rw,nosuid,nodev,size=128m,mode=1777 --shm-size 128m \
 --mount "type=bind,source=$input,target=/fixture,readonly" \
 --log-driver none --env HOME=/tmp/pw-home --env XDG_CONFIG_HOME=/tmp/pw-home/config --env XDG_CACHE_HOME=/tmp/pw-home/cache --env XDG_RUNTIME_DIR=/tmp/pw-home/runtime --env MIKE_DISPOSABLE_CHROMIUM=yes \
 --entrypoint /bin/sleep "$image" 60)"
pid="$(docker inspect --format '{{.State.Pid}}' "$cid")"
[[ "$pid" =~ ^[1-9][0-9]*$ ]]
group="$(awk -F: '$1=="0"{print $3}' "/proc/$pid/cgroup")"
[[ "$group" == /* && "$group" != / && "$group" != *..* ]]
cg="/sys/fs/cgroup$group"
test "$(cat "$cg/memory.max")" = 805306368
test "$(cat "$cg/memory.swap.max")" = 0
test "$(cat "$cg/pids.max")" = 256
read -r quota period < "$cg/cpu.max"; test "$quota" = "$period"
test "$(sudo readlink "/proc/$pid/ns/net")" != "$(readlink /proc/self/ns/net)"
test "$(sudo readlink "/proc/$pid/ns/pid")" != "$(readlink /proc/self/ns/pid)"
test "$(docker inspect --format '{{.HostConfig.ReadonlyRootfs}}' "$cid")" = true
test "$(docker inspect --format '{{.HostConfig.NetworkMode}}' "$cid")" = none
test "$(docker inspect --format '{{.HostConfig.Privileged}}' "$cid")" = false
test "$(docker inspect --format '{{range .Mounts}}{{if eq .Type "bind"}}{{.Destination}}:{{.RW}}{{else if ne .Type "tmpfs"}}unexpected{{end}}{{end}}' "$cid")" = /fixture:false
grep -Eq '^NoNewPrivs:[[:space:]]+1$' "/proc/$pid/status"
grep -Eq '^CapEff:[[:space:]]+0+$' "/proc/$pid/status"
# External host watchdog, not a browser process. Stop the whole container on deadline.
( sleep 40; timeout -k 2s 5s docker kill "$cid" >/dev/null 2>&1 || true ) & watchdog=$!
before="$(awk '$1=="usage_usec"{print $2}' "$cg/cpu.stat")"
( ulimit -f 2048; timeout -k 2s 45s docker exec "$cid" /bin/sh -ec 'umask 077; mkdir -p "$HOME" "$XDG_CONFIG_HOME" "$XDG_CACHE_HOME" "$XDG_RUNTIME_DIR"; if chroot / /bin/true 2>/dev/null; then echo "CHROOT-PREFLIGHT outer-unexpected"; exit 1; fi; if unshare --user --map-root-user chroot / /bin/true 2>/dev/null; then echo "CHROOT-PREFLIGHT nested-only"; else echo "CHROOT-PREFLIGHT nested-denied"; exit 1; fi; mkdir -m 700 /tmp/alpha-v2-phase-output; exec node /fixture/capture-one-phase.review.mjs "$1" /tmp/alpha-v2-phase-output' sh "$phase" > "$input/result.log" 2>&1 ) & capture=$!
# Read the actual renderer identity and process security from the host while it runs.
renderer=false
for _ in $(seq 1 100); do
 if ! kill -0 "$capture" 2>/dev/null; then break; fi
 while read -r candidate; do
  [[ "$candidate" =~ ^[1-9][0-9]*$ ]] || continue
  args="$(sudo cat "/proc/$candidate/cmdline" 2>/dev/null | tr '\0' ' ' || true)"
  if [[ "$args" == *--type=renderer* && "$args" != *--no-sandbox* ]]; then
   if sudo grep -Eq '^Seccomp:[[:space:]]+2$' "/proc/$candidate/status" 2>/dev/null && sudo grep -Eq '^NoNewPrivs:[[:space:]]+1$' "/proc/$candidate/status" 2>/dev/null; then
    inner_pid="$(sudo readlink "/proc/$candidate/ns/pid" 2>/dev/null || true)"
    inner_net="$(sudo readlink "/proc/$candidate/ns/net" 2>/dev/null || true)"
    if [[ -n "$inner_pid" && -n "$inner_net" && "$inner_pid" != "$(sudo readlink "/proc/$pid/ns/pid")" && "$inner_net" != "$(sudo readlink "/proc/$pid/ns/net")" ]]; then renderer=true; fi
   fi
  fi
 done < "$cg/cgroup.procs"
 [[ "$renderer" = true ]] && break
 sleep .1
done
status=0; wait "$capture" || status=$?
# Files leave the container only through exact fixed paths and a bounded pipe.
# Output remains in private temporary host quarantine, not Actions logs/artifacts.
if [[ "$status" = 0 && "$renderer" = true ]]; then
 for width in 390 820 1440; do
  path="/tmp/alpha-v2-phase-output/$width.png"
  test "$(timeout 5s docker exec "$cid" stat -c '%F:%a:%h' "$path")" = 'regular file:600:1'
  (umask 077; timeout 5s docker exec "$cid" cat "$path" | head -c 700001 > "$quarantine/$phase/$width.png")
  size="$(stat -c %s "$quarantine/$phase/$width.png")"
  test "$size" -ge 57 && test "$size" -le 700000
 done
fi
after="$(awk '$1=="usage_usec"{print $2}' "$cg/cpu.stat" 2>/dev/null || echo 0)"
kill "$watchdog" 2>/dev/null || true; wait "$watchdog" 2>/dev/null || true; watchdog=''
timeout -k 2s 5s docker kill "$cid" >/dev/null 2>&1 || true
test "$(docker inspect --format '{{.State.Running}}' "$cid")" = false
test ! -e "/proc/$pid"
if [[ -e "$cg/cgroup.events" ]]; then grep -q '^populated 0$' "$cg/cgroup.events"; else test ! -d "$cg"; fi
echo "PASS: $phase independently observed browser container closure"
test "$status" = 0 && test "$renderer" = true && test "$after" -gt "$before"
grep -Fx 'CHROOT-PREFLIGHT nested-only' "$input/result.log"
test "$(docker inspect --format '{{.State.OOMKilled}}' "$cid")" = false
test "$((after-before))" -le 60000000
total_cpu=$((total_cpu+after-before))
test "$total_cpu" -le 120000000
elapsed=$(( $(date +%s) - started ))
test "$elapsed" -le 60
total_wall=$((total_wall+elapsed))
test "$total_wall" -le 120
test "$cid" != "$last_cid"; last_cid="$cid"
docker rm "$cid" >/dev/null; cid=''
echo "PASS: $phase actual nested renderer; sampled CPU usec=$((after-before)); wall seconds=$elapsed"
done
# Only after both containers have been observed closed, decode actual PNGs
# using the reviewed file reader; no receipt, no provider evidence.
node "$p/phased-capture-review/verify-container-files.review.mjs" "$quarantine"

