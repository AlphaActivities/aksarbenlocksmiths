#!/usr/bin/env bash
# Local disposable capture only, invoked after durable slot observation.
set -euo pipefail
test "${MIKE_DURABLE_PHASE_REVIEW:-}" = yes
input="$1"; quarantine="$2"; phase="$3"; image="$4"; expected_manifest="$5"
[[ "$phase" == before || "$phase" == after ]]
cid=''; watchdog=''
cleanup(){
 if [[ -n "$watchdog" ]]; then kill "$watchdog" 2>/dev/null || true; wait "$watchdog" 2>/dev/null || true; fi
 if [[ -n "$cid" ]]; then docker rm -f "$cid" >/dev/null 2>&1 || true; fi
}
trap cleanup EXIT
 # No candidate code or network; mount only the phase-specific allowlist.
 cp "$input/$phase.css" "$input/assets/assets/admin.css"
 node --input-type=module - "$input" <<'JS'
import {createHash} from 'node:crypto';import {readFileSync,writeFileSync} from 'node:fs';
const dir=process.argv[2],sha=b=>createHash('sha256').update(b).digest('hex');
const manifest=['/admin/index.html','/assets/admin.css'].map(path=>{const bytes=readFileSync(dir+'/assets'+path);return {path,sha256:sha(bytes),length:bytes.length}});
writeFileSync(dir+'/input.json',JSON.stringify({manifest,manifestDigest:sha(JSON.stringify(manifest)),maxBytesEach:200000}));
JS
 test "$(node -p "require(process.argv[1]).manifestDigest" "$input/input.json")" = "$expected_manifest"
 started_ms="$(awk '{printf "%.0f",$1*1000}' /proc/uptime)"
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
  (umask 077; timeout 5s docker exec "$cid" cat "$path" | head -c 200001 > "$quarantine/$phase/$width.png")
  size="$(stat -c %s "$quarantine/$phase/$width.png")"
  test "$size" -ge 57 && test "$size" -le 200000
 done
fi
after="$(awk '$1=="usage_usec"{print $2}' "$cg/cpu.stat" 2>/dev/null || echo 0)"
peak_memory="$(cat "$cg/memory.peak")"
ended_ms="$(awk '{printf "%.0f",$1*1000}' /proc/uptime)"
kill "$watchdog" 2>/dev/null || true; wait "$watchdog" 2>/dev/null || true; watchdog=''
timeout -k 2s 5s docker kill "$cid" >/dev/null 2>&1 || true
test "$(docker inspect --format '{{.State.Running}}' "$cid")" = false
test ! -e "/proc/$pid"
if [[ -e "$cg/cgroup.events" ]]; then grep -q '^populated 0$' "$cg/cgroup.events"; cgroup_state=empty; else test ! -d "$cg"; cgroup_state=absent; fi
terminal_ms="$(awk '{printf "%.0f",$1*1000}' /proc/uptime)"
echo "PASS: $phase independently observed browser container closure"
test "$status" = 0 && test "$renderer" = true && test "$after" -gt "$before"
grep -Fx 'CHROOT-PREFLIGHT nested-only' "$input/result.log"
test "$(docker inspect --format '{{.State.OOMKilled}}' "$cid")" = false
test "$((after-before))" -le 60000000
test "$((terminal_ms-started_ms))" -le 60000
# Host observation, not renderer assertions. No claim of measuring scratch peak.
python3 - "$quarantine/$phase-host.json" "$phase" "$cid" "$pid" "$group" "$started_ms" "$ended_ms" "$terminal_ms" "$before" "$after" "$peak_memory" "$cgroup_state" "$image" "$expected_manifest" <<'PY'
import sys,json,os
out,phase,cid,pid,group,start,end,terminal,pre,post,mem,state,img,manifest=sys.argv[1:]
r=dict(phase=phase,containerId=cid,originalPid=int(pid),cgroupPath=group,startedMonoMs=int(start),endedMonoMs=int(end),terminalObservedMonoMs=int(terminal),preCpuUsec=int(pre),postCpuUsec=int(post),peakMemoryBytes=int(mem),cgroupState=state,imageDigest=img,manifestDigest=manifest,closed=True,nestedRendererObserved=True)
fd=os.open(out,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600)
with os.fdopen(fd,'w') as f: json.dump(r,f,separators=(',',':'))
PY
docker rm "$cid" >/dev/null; cid=''

