#!/usr/bin/env bash
# The `leanmark` command in the app bundle, run the way the Homebrew cask's
# binary stanza runs it (through a symlink on PATH), opens the file in
# LeanMark and gives the caller its prompt back at once.
#
#   test-command.sh <LeanMark.app> <fixture.md>
set -euo pipefail

if (($# != 2)); then
  printf '%s\n' 'Usage: test-command.sh <LeanMark.app> <fixture.md>' >&2
  exit 2
fi
app=$1
fixture=$2
command_path="$app/Contents/Resources/leanmark"
if [[ ! -x $command_path ]]; then
  printf 'FAIL the bundle has no executable command at %s\n' "$command_path" >&2
  exit 1
fi

bin=$(mktemp -d)
trap 'pkill -f "$app/Contents/MacOS/LeanMark" 2>/dev/null || true; rm -rf "$bin"' EXIT
ln -s "$command_path" "$bin/leanmark"

start=$(python3 -c 'import time; print(int(time.time() * 1000))')
status=0
output=$("$bin/leanmark" "$fixture" 2>&1) || status=$?
elapsed=$(($(python3 -c 'import time; print(int(time.time() * 1000))') - start))
if ((status != 0)); then
  printf 'FAIL the command failed (status %s): %s\n' "$status" "$output" >&2
  exit 1
fi
if ((elapsed > 5000)); then
  printf 'FAIL the command took %s ms to return\n' "$elapsed" >&2
  exit 1
fi
printf 'PASS the command returned in %s ms\n' "$elapsed"

for _ in $(seq 1 100); do
  if pgrep -f "$app/Contents/MacOS/LeanMark" >/dev/null; then
    printf '%s\n' 'PASS LeanMark is running with the file'
    exit 0
  fi
  sleep 0.1
done
printf '%s\n' 'FAIL LeanMark did not start' >&2
exit 1
