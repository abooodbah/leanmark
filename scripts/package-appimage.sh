#!/usr/bin/env bash
# Packages LeanMark as an AppImage from a build tree that scripts/package-linux.sh
# has already built and tested:
#   release/LeanMark-vX-linux-x86_64.AppImage and its .sha256 sidecar.
#
#   bash scripts/package-appimage.sh --build-dir BUILD [--output-dir release]
#        [--version X.Y.Z] [--tools-dir DIR]
#
# The AppImage holds LeanMark only. GTK 4, WebKitGTK 6.0 and libsoup 3 come
# from the system, as they do for the .deb; packaging/appimage/AppRun checks
# for them and names the packages to install when they are missing. A release
# WebKitGTK starts its helper processes only from the directory it was built
# for, so a bundled copy would not run its own helpers without patching it.
#
# appimagetool and the AppImage runtime are downloaded from pinned release
# URLs and checked against pinned SHA-256 digests before they are used.
set -euo pipefail

appimagetool_url="https://github.com/AppImage/appimagetool/releases/download/1.9.1/appimagetool-x86_64.AppImage"
appimagetool_sha256="ed4ce84f0d9caff66f50bcca6ff6f35aae54ce8135408b3fa33abfc3cb384eb0"
runtime_url="https://github.com/AppImage/type2-runtime/releases/download/20251108/runtime-x86_64"
runtime_sha256="2fca8b443c92510f1483a883f60061ad09b46b978b2631c807cd873a47ec260d"
app_id="io.github.abooodbah.leanmark"

script_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
repo_root=$(CDPATH= cd -- "$script_dir/.." && pwd -P)
build_dir=""
output_dir="$repo_root/release"
tools_dir=""
requested_version=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --build-dir|--output-dir|--tools-dir|--version)
      [[ $# -ge 2 ]] || { echo "$1 needs a value" >&2; exit 2; }
      case "$1" in
        --build-dir) build_dir=$2 ;;
        --output-dir) output_dir=$2 ;;
        --tools-dir) tools_dir=$2 ;;
        --version) requested_version=${2#v} ;;
      esac
      shift 2
      ;;
    *)
      echo "Unknown argument: $1" >&2
      exit 2
      ;;
  esac
done

[[ "$(uname -s)" == "Linux" && "$(uname -m)" == "x86_64" ]] || {
  echo "The AppImage must be produced on x86-64 Linux." >&2
  exit 1
}
[[ -n "$build_dir" ]] || { echo "--build-dir is required" >&2; exit 2; }
for command in cmake curl sha256sum objdump readelf node; do
  command -v "$command" >/dev/null || {
    echo "Required command was not found: $command" >&2
    exit 1
  }
done

# The tree must be the one the .deb was made from: configured for /usr and
# already built, so this script installs it and never compiles.
cache="$build_dir/CMakeCache.txt"
[[ -f "$cache" ]] || { echo "No CMake build tree at $build_dir" >&2; exit 1; }
grep -qx 'CMAKE_INSTALL_PREFIX:PATH=/usr' "$cache" || {
  echo "The build tree must be configured with -DCMAKE_INSTALL_PREFIX=/usr." >&2
  exit 1
}
[[ -x "$build_dir/leanmark" ]] || { echo "leanmark is not built in $build_dir" >&2; exit 1; }

version=$(node -e \
  'process.stdout.write(JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8")).version)' \
  -- "$repo_root/package.json")
if [[ -n "$requested_version" && "$requested_version" != "$version" ]]; then
  echo "Requested version $requested_version does not match package.json $version." >&2
  exit 1
fi

tools_dir=${tools_dir:-"$build_dir/appimage-tools"}
mkdir -p "$tools_dir" "$output_dir"

# Downloads $1 to $3 unless a file with digest $2 is already there, and
# refuses a file whose digest differs.
fetch_pinned() {
  local url=$1 digest=$2 target=$3
  if [[ ! -f "$target" ]] || ! echo "$digest  $target" | sha256sum -c --quiet - 2>/dev/null; then
    rm -f "$target"
    curl --fail --silent --show-error --location --retry 3 --output "$target.part" "$url"
    mv "$target.part" "$target"
  fi
  echo "$digest  $target" | sha256sum -c --quiet - || {
    echo "SHA-256 of $url does not match the pinned digest; refusing to use it." >&2
    rm -f "$target"
    exit 1
  }
}
fetch_pinned "$appimagetool_url" "$appimagetool_sha256" "$tools_dir/appimagetool-x86_64.AppImage"
fetch_pinned "$runtime_url" "$runtime_sha256" "$tools_dir/runtime-x86_64"
chmod +x "$tools_dir/appimagetool-x86_64.AppImage"

# --strip, as cpack strips the .deb's binary (CPACK_STRIP_FILES).
appdir="$build_dir/AppDir"
rm -rf "$appdir"
DESTDIR="$appdir" cmake --install "$build_dir" --strip >/dev/null

binary="$appdir/usr/bin/leanmark"
glibc_floor=$(objdump -T "$binary" | grep -oE 'GLIBC_[0-9]+\.[0-9]+' | sed 's/GLIBC_//' | sort -uV | tail -1)
[[ "$glibc_floor" =~ ^[0-9]+\.[0-9]+$ ]] || { echo "Could not read the glibc floor of leanmark." >&2; exit 1; }
# The libraries that tell whether the system has GTK 4, WebKitGTK 6.0 and
# libsoup 3 (the update check's HTTP client, which WebKitGTK also loads).
system_libraries=$(readelf -d "$binary" | grep -oE 'lib(gtk-4|webkitgtk-6\.0|soup-3\.0)\.so\.[0-9]+' | sort -u | tr '\n' ' ')
system_libraries=${system_libraries% }
[[ "$system_libraries" == *libgtk-4.so.* && "$system_libraries" == *libwebkitgtk-6.0.so.* &&
   "$system_libraries" == *libsoup-3.0.so.* ]] || {
  echo "leanmark does not link GTK 4, WebKitGTK 6.0 and libsoup 3 as expected: $system_libraries" >&2
  exit 1
}

sed -e "s/@GLIBC_FLOOR@/$glibc_floor/" -e "s/@SYSTEM_LIBRARIES@/$system_libraries/" \
  "$repo_root/packaging/appimage/AppRun" >"$appdir/AppRun"
chmod 0755 "$appdir/AppRun"
cp "$appdir/usr/share/applications/$app_id.desktop" "$appdir/$app_id.desktop"
cp "$appdir/usr/share/icons/hicolor/256x256/apps/$app_id.png" "$appdir/$app_id.png"
ln -s "$app_id.png" "$appdir/.DirIcon"
# AppImage tools and catalogs look for AppStream metadata under this name.
# CI validates it with appstreamcli, so appimagetool runs with --no-appstream.
mv "$appdir/usr/share/metainfo/$app_id.metainfo.xml" "$appdir/usr/share/metainfo/$app_id.appdata.xml"

artifact="$output_dir/LeanMark-v${version}-linux-x86_64.AppImage"
rm -f "$artifact" "$artifact.sha256"
export SOURCE_DATE_EPOCH=${SOURCE_DATE_EPOCH:-$(git -C "$repo_root" log -1 --format=%ct)}
# appimagetool is itself an AppImage; extracting it avoids needing FUSE here.
ARCH=x86_64 APPIMAGE_EXTRACT_AND_RUN=1 "$tools_dir/appimagetool-x86_64.AppImage" \
  --runtime-file "$tools_dir/runtime-x86_64" --no-appstream "$appdir" "$artifact"
[[ -f "$artifact" ]] || { echo "Expected AppImage was not created: $artifact" >&2; exit 1; }

checksum=$(sha256sum "$artifact" | awk '{print $1}')
printf '%s  %s\n' "$checksum" "$(basename -- "$artifact")" >"$artifact.sha256"
echo "LeanMark $version AppImage: $(stat -c %s "$artifact") bytes, glibc $glibc_floor or newer," \
  "system libraries: $system_libraries, usr/bin/leanmark sha256 $(sha256sum "$binary" | awk '{print $1}')"
