#!/usr/bin/env bash
# `leanmark FILE` from a terminal or a script returns at once and leaves the
# reader running, as the README's terminal and AI agent lines promise.
#
#   Test-LinuxCommand.sh <leanmark executable> <fixture.md>
#
# The caller captures the command's output, as `$(...)` and an agent's shell
# do, so it waits for the process and for every copy of its output pipe. The
# reader must give both back within a few seconds, keep running in a session
# of its own, and still be running a moment later.
set -euo pipefail

if (($# != 2)); then
  printf '%s\n' 'Usage: Test-LinuxCommand.sh <leanmark> <fixture.md>' >&2
  exit 2
fi
executable=$1
fixture=$(readlink -f -- "$2")
config=$(mktemp -d)
reader=""
cleanup() {
  if [[ -n $reader ]]; then
    kill "$reader" 2>/dev/null || true
  fi
  rm -rf "$config"
}
trap cleanup EXIT
export XDG_CONFIG_HOME="$config"

start=$(date +%s%N)
status=0
output=$(timeout 10 "$executable" "$fixture" 2>&1) || status=$?
elapsed=$((($(date +%s%N) - start) / 1000000))
if ((status != 0)); then
  printf 'FAIL the command did not return cleanly (status %s): %s\n' "$status" "$output" >&2
  exit 1
fi
if ((elapsed > 3000)); then
  printf 'FAIL the command took %s ms to give the caller its prompt back\n' "$elapsed" >&2
  exit 1
fi
printf 'PASS the command returned in %s ms\n' "$elapsed"

for _ in $(seq 1 50); do
  reader=$(pgrep -n -f -- "^$executable $fixture" || true)
  [[ -n $reader ]] && break
  sleep 0.1
done
if [[ -z $reader ]]; then
  printf '%s\n' 'FAIL no reader is running after the command returned' >&2
  exit 1
fi
if [[ $(ps -o sid= -p "$reader" | tr -d ' ') == $(ps -o sid= -p $$ | tr -d ' ') ]]; then
  printf '%s\n' 'FAIL the reader stayed in the caller session' >&2
  exit 1
fi
sleep 2
if ! kill -0 "$reader" 2>/dev/null; then
  printf '%s\n' 'FAIL the reader stopped after the command returned' >&2
  exit 1
fi
printf '%s\n' 'PASS the reader keeps running in its own session'
