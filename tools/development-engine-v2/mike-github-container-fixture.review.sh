#!/usr/bin/env bash
# Synthetic trusted workload only. No browser, network, credentials or live assets.
set -euo pipefail
test "${MIKE_DISPOSABLE_CONTAINER:-}" = yes
test "$(stat -fc %T /sys/fs/cgroup)" = cgroup2fs
test "$(docker info --format '{{.CgroupVersion}}')" = 2
# Pull only the same public PG17 fixture image used by the SQL service; pin this
# job to the locally resolved immutable image ID. Production browser pin TBD.
docker pull postgres:17 >/dev/null
image="$(docker image inspect postgres:17 --format '{{.Id}}')"
[[ "$image" =~ ^sha256:[a-f0-9]{64}$ ]]
name="alpha-v2-synthetic-containment-${GITHUB_RUN_ID:-fixture}-${GITHUB_RUN_ATTEMPT:-1}"
cid=''
cleanup(){ if [[ -n "$cid" ]]; then docker rm -f "$cid" >/dev/null 2>&1 || true; fi; }
trap cleanup EXIT
# Read-only root, private PID and network namespaces, no host mounts or sockets,
# small bounded tmpfs, no privileged mode/capabilities, no inherited secrets.
cid="$(docker run -d --name "$name" --network none --ipc private --read-only  --cap-drop ALL --security-opt no-new-privileges --user 65534:65534  --pids-limit 32 --memory 64m --memory-swap 64m --cpus 0.25  --tmpfs /tmp:rw,nosuid,nodev,noexec,size=1m --tmpfs /var/lib/postgresql/data:rw,nosuid,nodev,noexec,size=1m --shm-size 1m --log-driver none  --entrypoint /bin/sh "$image" -c 'while :; do :; done')"
pid="$(docker inspect --format '{{.State.Pid}}' "$cid")"
[[ "$pid" =~ ^[1-9][0-9]*$ ]]
# Independent host readback of actual kernel configuration, not container claims.
group="$(awk -F: '$1=="0" {print $3}' "/proc/$pid/cgroup")"
[[ "$group" == /* && "$group" != / && "$group" != *..* ]]
cg="/sys/fs/cgroup$group"
test -d "$cg"
test "$(cat "$cg/memory.max")" = 67108864
test "$(cat "$cg/memory.swap.max")" = 0
test "$(cat "$cg/pids.max")" = 32
read -r quota period < "$cg/cpu.max"
test "$quota" -gt 0; test "$period" -gt 0; test "$((quota*4))" -eq "$period"
test "$(sudo readlink "/proc/$pid/ns/net")" != "$(readlink /proc/self/ns/net)"
test "$(sudo readlink "/proc/$pid/ns/pid")" != "$(readlink /proc/self/ns/pid)"
test "$(docker inspect --format '{{.HostConfig.NetworkMode}}' "$cid")" = none
test "$(docker inspect --format '{{.HostConfig.ReadonlyRootfs}}' "$cid")" = true
test "$(docker inspect --format '{{.HostConfig.Privileged}}' "$cid")" = false
test "$(docker inspect --format '{{len .HostConfig.Binds}}' "$cid")" = 0
# Reject implicit image volumes as well as explicit host binds.
test "$(docker inspect --format '{{range .Mounts}}{{if ne .Type "tmpfs"}}bad{{end}}{{end}}' "$cid")" = ""
test "$(docker inspect --format '{{.HostConfig.LogConfig.Type}}' "$cid")" = none
grep -Eq '^NoNewPrivs:[[:space:]]+1$' "/proc/$pid/status"
grep -Eq '^CapEff:[[:space:]]+0+$' "/proc/$pid/status"
# Observe actual aggregate CPU consumption under rate limit, not a claimed
# absolute total budget. Bound the sample independently on the host.
before="$(awk '$1=="usage_usec" {print $2}' "$cg/cpu.stat")"
sleep 1
after="$(awk '$1=="usage_usec" {print $2}' "$cg/cpu.stat")"
test "$after" -gt "$before"
echo "PASS: observed cgroup v2 memory/swap/PID/CPU rate, isolated namespaces, readonly root; sampled CPU usec=$((after-before))"
# Independent host termination and readback. An absent group is acceptable only
# after Docker reports non-running and the observed original PID has exited.
# Timeout is a bounded CLI backstop, NOT a demonstrated hard provider lifetime.
timeout -k 2s 5s docker kill "$cid" >/dev/null
test "$(docker inspect --format '{{.State.Running}}' "$cid")" = false
test ! -e "/proc/$pid"
if [[ -e "$cg/cgroup.events" ]]; then grep -q '^populated 0$' "$cg/cgroup.events"; else test ! -d "$cg"; fi
echo 'PASS: independent synthetic container termination and cgroup closure'
