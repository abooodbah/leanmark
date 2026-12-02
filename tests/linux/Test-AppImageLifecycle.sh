#!/usr/bin/env bash
# The AppImage in a clean container that never had LeanMark. Supports ubuntu,
# fedora and arch images. As root it:
#   1. runs the AppImage before GTK 4 and WebKitGTK 6.0 are installed and
#      checks the message that names the missing libraries and the packages,
#      on standard error and through a desktop dialog tool;
#      then, with a stand-in getconf, checks that a C library one minor
#      version below the floor gets the message that names the floor, and
#      that the floor itself does not;
#   2. installs the distribution's GTK 4 and WebKitGTK 6.0 packages;
#   3. runs --smoke-test on fixtures given by relative paths: simple.md through
#      a FUSE mount and with APPIMAGE_EXTRACT_AND_RUN=1, and showcase.md
#      (diagrams and a local image) through a FUSE mount, and checks that each
#      exits 0 and leaves no mount or process behind;
#   4. puts a broken /usr/share/leanmark/assets/reader.html in place, as an
#      installed .deb of another version would, and checks that the AppImage
#      still renders with its own assets;
#   5. times launch to smoke PASS on simple.md.
# CI runs it in a fresh container started with --privileged (WebKit's bwrap
# sandbox needs user namespaces, and the FUSE mount needs /dev/fuse):
#   docker run --rm --privileged -v "$PWD:/w" -w /w fedora:45 \
#     bash tests/linux/Test-AppImageLifecycle.sh release/LeanMark-vX-linux-x86_64.AppImage
set -euo pipefail

if [[ $# -ne 1 ]]; then
  echo "Usage: Test-AppImageLifecycle.sh <LeanMark.AppImage>" >&2
  exit 2
fi
appimage_source=$(realpath -- "$1")
fixtures=$(realpath -- tests/fixtures)
runs=${LEANMARK_TIMING_RUNS:-10}
pass_line='Linux WebKit host smoke test passed.'
fail() { echo "$*" >&2; exit 1; }

# shellcheck disable=SC1091
. /etc/os-release
case "$ID" in
  ubuntu|debian)
    export DEBIAN_FRONTEND=noninteractive
    apt-get update -qq
    install() { apt-get install -y --no-install-recommends "$@"; }
    tools=(xvfb dbus dbus-x11 fuse3 procps)
    libraries=(libgtk-4-1 libwebkitgtk-6.0-4)
    install_hint="sudo apt install libgtk-4-1 libwebkitgtk-6.0-4"
    ;;
  fedora)
    install() { dnf -y install --setopt=install_weak_deps=False "$@"; }
    tools=(xorg-x11-server-Xvfb dbus-daemon fuse3 procps-ng which)
    libraries=(gtk4 webkitgtk6.0)
    install_hint="sudo dnf install gtk4 webkitgtk6.0"
    ;;
  arch)
    # A full upgrade, so the packages installed below match the synced
    # repositories even after they move past the pinned image.
    pacman -Syu --noconfirm >/dev/null
    install() { pacman -S --noconfirm --needed "$@"; }
    tools=(xorg-server-xvfb dbus fuse3 procps-ng which)
    libraries=(gtk4 webkitgtk-6.0)
    install_hint="sudo pacman -S gtk4 webkitgtk-6.0"
    ;;
  *)
    fail "Unsupported distribution: $ID"
    ;;
esac

echo "== $PRETTY_NAME, $(ldd --version | head -1)"
if command -v leanmark >/dev/null 2>&1 || [[ -e /usr/share/leanmark ]]; then
  fail "This container already has LeanMark; the test needs one that never had it."
fi
install "${tools[@]}" >/tmp/tools.log 2>&1 || { tail -20 /tmp/tools.log; fail "Test tools did not install."; }

# A copy outside the bind mount, executable, as a user's download would be.
appimage=/opt/LeanMark.AppImage
cp -- "$appimage_source" "$appimage"
chmod 0755 "$appimage"
echo "$(stat -c %s "$appimage") bytes: $(basename -- "$appimage_source")"
documents=$(mktemp -d)
cp -R -- "$fixtures/." "$documents/"
export XDG_CONFIG_HOME
XDG_CONFIG_HOME=$(mktemp -d)
cd "$documents"

echo "== 1. without GTK 4 and WebKitGTK 6.0"
if ls /usr/lib*/libwebkitgtk-6.0.so.* /usr/lib/*/libwebkitgtk-6.0.so.* >/dev/null 2>&1; then
  fail "WebKitGTK 6.0 is already installed, so the missing-library case cannot run."
fi
# A stand-in for zenity records what a desktop launch would have shown.
fake_bin=$(mktemp -d)
printf '#!/bin/sh\nprintf "%%s\\n" "$@" > %s/zenity.args\n' "$fake_bin" >"$fake_bin/zenity"
chmod 0755 "$fake_bin/zenity"
status=0
DISPLAY=:404 PATH="$fake_bin:$PATH" "$appimage" --smoke-test simple.md >/tmp/missing.out 2>/tmp/missing.err || status=$?
cat /tmp/missing.err
[[ $status -eq 127 ]] || fail "Expected exit 127 without the libraries, got $status."
grep -q 'libwebkitgtk-6.0.so.4' /tmp/missing.err || fail "The message does not name libwebkitgtk-6.0.so.4."
grep -qF "$install_hint" /tmp/missing.err || fail "The message does not give: $install_hint"
[[ -f "$fake_bin/zenity.args" ]] || fail "No desktop dialog was shown for a launch with a display."
grep -q 'libwebkitgtk-6.0.so.4' "$fake_bin/zenity.args" || fail "The dialog does not name the missing library."
rm -rf "$fake_bin"

echo "== 1b. the C library at the floor and one minor version below it"
# Every image here has a newer glibc than the floor, so a stand-in getconf
# reports the versions. The floor is the one packed into this AppImage.
extract=$(mktemp -d)
(cd "$extract" && "$appimage" --appimage-extract AppRun >/dev/null)
floor=$(sed -n 's/^glibc_floor=\([0-9]*\.[0-9]*\)$/\1/p' "$extract/squashfs-root/AppRun")
rm -rf "$extract"
[[ "$floor" =~ ^([0-9]+)\.([0-9]+)$ && ${BASH_REMATCH[2]} -gt 0 ]] || fail "Could not read the glibc floor from AppRun: '$floor'"
below="${BASH_REMATCH[1]}.$((BASH_REMATCH[2] - 1))"
fake_bin=$(mktemp -d)
for reported in "$below" "$floor"; do
  printf '#!/bin/sh\necho "glibc %s"\n' "$reported" >"$fake_bin/getconf"
  chmod 0755 "$fake_bin/getconf"
  status=0
  PATH="$fake_bin:$PATH" "$appimage" --smoke-test simple.md >/dev/null 2>/tmp/glibc.err || status=$?
  echo "glibc $reported: exit $status, $(head -1 /tmp/glibc.err)"
  [[ $status -eq 127 ]] || fail "Expected exit 127 with glibc $reported and no WebKitGTK, got $status."
  if [[ "$reported" == "$below" ]]; then
    grep -qF "needs the GNU C library $floor or newer; this system has $below." /tmp/glibc.err ||
      fail "The message does not name the glibc floor $floor and the system's glibc $below."
  else
    grep -q 'GNU C library' /tmp/glibc.err && fail "glibc $floor is the floor, but the message says it is too old."
    grep -q 'libwebkitgtk-6.0.so.4' /tmp/glibc.err ||
      fail "With glibc $floor the message should name the missing libraries."
  fi
done
rm -rf "$fake_bin"

echo "== 2. install the distribution's GTK 4 and WebKitGTK 6.0"
install "${libraries[@]}" >/tmp/libraries.log 2>&1 || { tail -20 /tmp/libraries.log; fail "The libraries did not install."; }
for package in "${libraries[@]}"; do echo "installed $package"; done

# One X server and one session bus for every run below, started outside the
# timed part.
Xvfb :99 -screen 0 1280x1024x24 -nolisten tcp >/tmp/xvfb.log 2>&1 &
for ((wait = 0; wait < 100; wait++)); do
  [[ -S /tmp/.X11-unix/X99 ]] && break
  sleep 0.1
done
[[ -S /tmp/.X11-unix/X99 ]] || { cat /tmp/xvfb.log; fail "Xvfb did not start."; }
export DISPLAY=:99
DBUS_SESSION_BUS_ADDRESS=$(dbus-daemon --session --fork --print-address=1)
export DBUS_SESSION_BUS_ADDRESS
export WEBKIT_DISABLE_COMPOSITING_MODE=1 GTK_A11Y=none

processes='usr/bin/leanmark|WebKitWebProcess|WebKitNetworkProcess'
smoke() { # label, document, then any environment assignments for the run
  local label=$1 document=$2 output status=0
  shift 2
  output=$(env "$@" timeout 90 "$appimage" --smoke-test "$document" 2>&1) || status=$?
  if [[ $status -ne 0 ]] || ! grep -qF "$pass_line" <<<"$output"; then
    tail -30 <<<"$output"
    fail "The AppImage failed its smoke test ($label, exit $status)."
  fi
  echo "$label: $pass_line exit 0"
  # The runtime unmounts and WebKit's helpers exit just after LeanMark does,
  # so allow them up to 3 seconds.
  local wait
  for ((wait = 0; wait < 30; wait++)); do
    grep -qs ' /tmp/.mount_' /proc/mounts || pgrep -f "$processes" >/dev/null || break
    sleep 0.1
  done
  if grep -qs ' /tmp/.mount_' /proc/mounts; then
    fail "The AppImage left its mount behind ($label)."
  fi
  if pgrep -f "$processes" >/dev/null; then
    pgrep -af "$processes" >&2
    fail "LeanMark processes are still running ($label)."
  fi
}

echo "== 3. smoke tests with relative document paths"
smoke "simple.md, FUSE mount" simple.md
smoke "simple.md, extract and run" simple.md APPIMAGE_EXTRACT_AND_RUN=1
smoke "showcase.md, FUSE mount" showcase.md

echo "== 4. a different reader.html in /usr/share/leanmark/assets"
mkdir -p /usr/share/leanmark/assets
printf '<!doctype html><title>not this one</title>\n' >/usr/share/leanmark/assets/reader.html
smoke "beside another version's assets" simple.md
rm -rf /usr/share/leanmark

echo "== 5. launch to smoke PASS on simple.md, $runs runs"
# From starting the AppImage to its exit after the reader passed the smoke
# probe: the runtime's mount, LeanMark's start, the first page and the probe.
median() { sort -n | awk '{a[NR]=$1} END {print (NR % 2) ? a[(NR + 1) / 2] : int((a[NR / 2] + a[NR / 2 + 1]) / 2)}'; }
walls=()
for ((run = 1; run <= runs; run++)); do
  start=$(date +%s%N)
  status=0
  output=$(timeout 90 "$appimage" --smoke-test simple.md 2>&1) || status=$?
  walls+=($(( ($(date +%s%N) - start) / 1000000 )))
  [[ $status -eq 0 ]] && grep -qF "$pass_line" <<<"$output" || { tail -20 <<<"$output"; fail "Run $run did not pass."; }
done
echo "AppImage launch to smoke PASS: median $(printf '%s\n' "${walls[@]}" | median) ms" \
  "(runs: $(printf '%s ' "${walls[@]}"))"
echo "LeanMark AppImage lifecycle check passed on $PRETTY_NAME."
