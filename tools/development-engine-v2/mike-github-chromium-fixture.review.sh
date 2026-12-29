#!/usr/bin/env bash
# No provider credentials, live assets, or public screenshot artifacts.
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
cp "$p/mike-github-chromium-fixture.review.mjs" "$p/mike-png-pixels.review.mjs" "$input/"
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
( ulimit -f 2048; timeout -k 2s 45s docker exec "$cid" /bin/sh -ec 'umask 077; mkdir -p "$HOME" "$XDG_CONFIG_HOME" "$XDG_CACHE_HOME" "$XDG_RUNTIME_DIR"; if chroot / /bin/true 2>/dev/null; then echo "CHROOT-PREFLIGHT outer-unexpected"; exit 1; fi; if unshare --user --map-root-user chroot / /bin/true 2>/dev/null; then echo "CHROOT-PREFLIGHT nested-only"; else echo "CHROOT-PREFLIGHT nested-denied"; exit 1; fi; exec node /fixture/mike-github-chromium-fixture.review.mjs' > "$input/result.log" 2>&1 ) & capture=$!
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
after="$(awk '$1=="usage_usec"{print $2}' "$cg/cpu.stat" 2>/dev/null || echo 0)"
kill "$watchdog" 2>/dev/null || true; wait "$watchdog" 2>/dev/null || true; watchdog=''
timeout -k 2s 5s docker kill "$cid" >/dev/null 2>&1 || true
test "$(docker inspect --format '{{.State.Running}}' "$cid")" = false
test ! -e "/proc/$pid"
if [[ -e "$cg/cgroup.events" ]]; then grep -q '^populated 0$' "$cg/cgroup.events"; else test ! -d "$cg"; fi
echo 'PASS: independently observed browser container closure'
if [[ "$status" != 0 || "$renderer" != true || "$after" -le "$before" ]]; then
 grep -E '^(FAIL: sandboxed synthetic browser capture denied stage=[a-z0-9-]+ code=[a-z-]+|SANDBOX-STATUS namespace=(true|false) pid=(true|false) net=(true|false) seccomp=(true|false))$' "$input/result.log" || true
 grep -E '^(CHROOT-PREFLIGHT (outer-unexpected|nested-only|nested-denied)|BROWSER-DIAGNOSTIC [a-z0-9-]+: [A-Za-z0-9 ._:(),+?=-]{1,240})$' "$input/result.log" | head -n 8 || true
 echo 'HOLD: sandboxed browser fixture did not meet all checks'; exit 1
fi
grep -E '^PASS: six synthetic PNG captures; 18 computed CSS groups; three distinct pixel pairs; Chrome namespace and Seccomp-BPF sandbox; bytes=[0-9]+$' "$input/result.log"
grep -Fx 'CHROOT-PREFLIGHT nested-only' "$input/result.log"
echo "PASS: actual renderer nested PID/network namespaces observed; aggregate sampled CPU usec=$((after-before)); fixture image=$image"
# Controller executes only after observed container closure. Not inside Chromium.
test "${MIKE_BROWSER_INTAKE:-}" = yes
node "$p/trusted-runtime/mike-github-browser-intake.review.mjs" "$input/result.log"

