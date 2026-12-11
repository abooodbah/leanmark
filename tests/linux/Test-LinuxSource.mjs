import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const testDirectory = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(testDirectory, "..", "..");
const read = (relative) => readFile(path.join(root, relative), "utf8");

const [host, header, cmake, reader, html, desktop, metainfo] =
  await Promise.all([
    read("src/linux/LinuxApp.cpp"),
    read("src/linux/LinuxApp.h"),
    read("CMakeLists.txt"),
    read("assets/reader.js"),
    read("assets/reader.html"),
    read("packaging/linux/io.github.abooodbah.leanmark.desktop"),
    read("packaging/linux/io.github.abooodbah.leanmark.metainfo.xml.in")
  ]);

for (const guard of [
  // The app scheme serves KaTeX and highlight.js from the shared core list, or
  // math and code colours fail here.
  /AppAssetContentType[\s\S]*core::LazyAssetContentType\(relativePath\)/,
  // Code copy goes through the host, which caps the text it accepts.
  /\\"copyText\\":true/,
  /StartsWithInsensitive\(message, "copy-text\|"\)[\s\S]*CopyText\(/,
  /kCopyTextMaxBytes/,
  /webkit_network_session_new_ephemeral/,
  /webkit_web_context_set_cache_model[\s\S]*WEBKIT_CACHE_MODEL_DOCUMENT_VIEWER/,
  /webkit_web_context_register_uri_scheme/,
  /webkit_security_manager_register_uri_scheme_as_local/,
  /webkit_security_manager_register_uri_scheme_as_secure/,
  /script-message-received::leanmark/,
  /webkit_user_content_manager_register_script_message_handler/,
  /webkit_web_view_get_uri[\s\S]*kReaderUrl/,
  /WEBKIT_POLICY_DECISION_TYPE_NAVIGATION_ACTION/,
  /WEBKIT_POLICY_DECISION_TYPE_NEW_WINDOW_ACTION/,
  /webkit_permission_request_deny/,
  /WEBKIT_PERMISSION_STATE_DENIED/,
  /webkit_download_cancel/,
  /webkit_script_dialog_close/,
  /webkit_file_chooser_request_cancel/,
  /g_app_info_launch_default_for_uri/,
  /core::IsPathWithin/,
  /kMaximumImageBytes/
]) {
  assert.match(host, guard, `Linux host security guard is missing: ${guard}`);
}

// A launch returns to its caller at once, but a smoke test or an update check
// test must run in the foreground (or it passes without checking anything,
// or loses its output), and an AppImage must not outlive its mount.
const entry = await read("src/linux/main.cpp");
assert.match(
  entry,
  /const bool testLaunch = state\.smokeTest \|\| state\.update\.endpoint \|\|\s*state\.update\.now \|\| state\.update\.store \|\|\s*g_getenv\("LEANMARK_TEST_SCRIPT"\) != nullptr;\s*if \(!testLaunch && g_getenv\("APPIMAGE"\) == nullptr\) \{\s*DetachFromCaller\(\);/,
  "the Linux entry point must detach every launch but a smoke test or an AppImage"
);

assert.doesNotMatch(
  host,
  /webkit_web_context_set_sandbox_enabled/,
  "WebKitGTK 6.0 sandboxing is mandatory; the removed toggle must not be used"
);
assert.doesNotMatch(
  host,
  /\b(?:system|popen|execl|execv|fork)\s*\(/,
  "Linux external links and files must never pass through a shell/process API"
);
assert.match(
  host,
  /window\.LeanMarkHost[\s\S]*\.receive\(/,
  "native-to-reader delivery must use the shared LeanMarkHost contract"
);
assert.match(
  host,
  /documentBaseUrl[\\\"]+:[\\\"]+.*kDocumentBaseUrl/,
  "document messages must select the confined Linux image origin"
);
assert.match(
  header,
  /WebKitNetworkSession\* networkSession_/,
  "the ephemeral network session must have explicit host ownership"
);

assert.match(
  reader,
  /window\.webkit[\s\S]*messageHandlers[\s\S]*leanmark/,
  "the shared reader must expose the WebKitGTK bridge"
);
assert.match(
  reader,
  /window\.LeanMarkHost\s*=\s*Object\.freeze/,
  "the reader must expose one frozen native-delivery surface"
);
assert.match(
  html,
  /img-src[^;]*leanmark-doc:/,
  "the CSP must allow only the confined Linux document-image scheme"
);

// Saved and requested themes go through the shared core parser, so dim and
// dusk load here too and an unknown saved value falls back to the system theme.
assert.ok(
  (host.match(/core::ParseTheme\(/g) || []).length >= 2,
  "saved and requested themes must go through the shared parser"
);
assert.doesNotMatch(
  host,
  /(?:requested|saved) == "(?:light|dark)"/,
  "theme names must not be compared by hand"
);

// Zoom is applied inside the page, so the toolbar keeps its size: the web
// view's own zoom level stays at 1.0.
const zoomCalls = [...host.matchAll(/webkit_web_view_set_zoom_level\(\s*webView_,\s*([^)]+)\)/g)];
assert.ok(zoomCalls.length >= 1, "the web view must be pinned to a zoom level of 1.0");
for (const call of zoomCalls) {
  assert.equal(call[1].trim(), "1.0",
    "the web view must stay at 100%; the reader zooms the document itself");
}
// The text width is saved like the theme, read through the shared parser.
assert.match(host, /core::ParseTextWidth\(/, "the saved width must go through the shared parser");
assert.match(host, /g_key_file_get_string\(\s*settings,\s*"Reader",\s*"Width"/,
  "the width must be read from [Reader] Width");
assert.match(host, /g_key_file_set_string\(\s*settings,\s*"Reader",\s*"Width"/,
  "the width must be saved to [Reader] Width");

// A file dropped on the window is caught in the capture phase, before
// WebKit's own drop handling would try to navigate to it.
assert.match(host,
  /gtk_drop_target_new\(GDK_TYPE_FILE_LIST[\s\S]{0,200}?GTK_PHASE_CAPTURE[\s\S]{0,200}?"drop", G_CALLBACK\(OnFilesDropped\)/,
  "files dropped on the window must be opened by the host");
assert.match(host, /OnFilesDropped\([\s\S]*?g_file_get_path\([\s\S]*?OpenDocument\(/,
  "dropped files must be opened by their local paths");
// A drag that starts inside the page (a link to a local file) has a GdkDrag
// in this process and goes on to WebKit, so a dropped link cannot open what
// a click on it refuses.
assert.match(host, /"accept", G_CALLBACK\(OnAcceptDrop\)/,
  "the file drop target must decide which drags it takes");
assert.match(host,
  /gboolean LinuxApp::OnAcceptDrop\([\s\S]*?\{\s*if \(gdk_drop_get_drag\(drop\) != nullptr\) \{\s*return FALSE;/,
  "a drag from inside the app must not be taken as a file drop");
// One drop opens at most 64 files, as on Windows, and only Markdown files;
// a drop with none keeps the document and says what LeanMark opens.
assert.match(host, /constexpr std::size_t kMaximumForwardedPaths = 64;/,
  "a drop must open no more files than Windows allows");
const dropHandler = host.match(/gboolean LinuxApp::OnFilesDropped\([\s\S]*?\n\}\n/)?.[0] ?? "";
assert.match(dropHandler, /paths\.size\(\) < kMaximumForwardedPaths/,
  "a drop must stop at 64 files");
assert.match(dropHandler,
  /if \(!core::IsSupportedMarkdownPath\(dropped\)\) \{\s*unsupported = true;\s*continue;/,
  "dropped files must be Markdown files before one replaces the document");
assert.match(dropHandler,
  /if \(paths\.empty\(\)\) \{\s*if \(unsupported\) \{\s*app->SendStatus\(\s*"LeanMark opens \.md, \.markdown, \.mdown, and \.mkd files\.",\s*"warning"\);[\s\S]*?return TRUE;\s*\}\s*app->OpenDocument\(paths\.front\(\)\);/,
  "a drop with no Markdown file must keep the document and say what LeanMark opens");

// The optional update check (docs/update-check.md): one GET with libsoup,
// which WebKitGTK already loads, with no cookie jar and no redirect, read up
// to 1 MiB; the time saved before the request; test mode kept out of the
// user's settings; a late answer dropped; and saving the settings keeps the
// [Updates] group it does not write.
for (const guard of [
  /soup_session_new_with_options\(\s*"user-agent", update::kUserAgent/,
  /SOUP_MESSAGE_NO_REDIRECT/,
  /update::kMaximumResponseBytes/,
  /soup_message_get_status\(message\) == SOUP_STATUS_OK/,
  /g_task_run_in_thread\(task, OnUpdateRequest\)/,
  /update::RulesForLaunch\(/,
  /update::KeepsAnswer\(state\.enabled, generation, state\.generation\)/,
  /\+\+state\.generation;/,
  /ReadUpdateValues\(false\);[\s\S]{0,400}?if \(!state\.enabled \|\| !update::CheckIsDue/,
  /if \(!SaveUpdateCheckTime\(\)\) \{/,
  /g_timeout_add_seconds\(update::kTimeoutSeconds[\s\S]{0,300}?g_cancellable_cancel\(current\.cancel\)/,
  /soup_session_send\(session, message, cancel, &error\)/,
  /update::ShowsNotice\(/,
  /update::ReleaseUrl\(\*state\.found\)/,
  /"LEANMARK_VERSION"|LEANMARK_VERSION/
]) {
  assert.match(host, guard, `Linux update check guard is missing: ${guard}`);
}
assert.doesNotMatch(host, /soup_cookie_jar|SOUP_TYPE_COOKIE_JAR|soup_cache_new/,
  "the update check keeps no cookie jar and no cache");
assert.ok(host.indexOf("state.lastCheck = now;") < host.indexOf("g_task_run_in_thread"),
  "the time of a check is saved before its request");
// Each update value is written alone; the general save never writes them.
const saveStart = host.indexOf("void LinuxApp::SaveSettings() const {");
const saveSettings = host.slice(saveStart, host.indexOf("\n}\n", saveStart));
assert.doesNotMatch(saveSettings, /"Updates"/, "the general settings save must not write the update values");
assert.match(host,
  /void LinuxApp::SaveSettings\(\) const \{[\s\S]*?g_key_file_load_from_file\(\s*settings, settingsPath/,
  "saving the settings loads the file first, keeping groups it does not write");
assert.match(cmake, /pkg_check_modules\(SOUP[^\n]*libsoup-3\.0/);
assert.match(cmake, /"LEANMARK_VERSION=\\"\$\{PROJECT_VERSION\}\\""/);
assert.match(cmake, /leanmark-linux-update-check/);

assert.match(cmake, /pkg_check_modules\(GTK4[^\n]*gtk4>=4\.10/);
assert.match(cmake, /pkg_check_modules\(WEBKITGTK[^\n]*webkitgtk-6\.0>=2\.44/);
assert.match(cmake, /scripts\/stage-runtime-assets\.mjs/);
assert.match(cmake, /CPACK_DEBIAN_PACKAGE_SHLIBDEPS/);
assert.match(desktop, /^Exec=leanmark %F$/m);
assert.match(desktop, /^MimeType=text\/markdown;text\/x-markdown;$/m);
assert.match(metainfo, /<id>io\.github\.abooodbah\.leanmark<\/id>/);

// The AppImage: made in the linux job from the tree the .deb was built from,
// uploaded with the .deb, tested in clean containers, and required, checked
// and attested by the release job like every other asset.
const workflow = await read(".github/workflows/build.yml");
const job = (name) => {
  const start = workflow.search(new RegExp(`^  ${name}:\\n`, "m"));
  assert.ok(start >= 0, `build.yml has no ${name} job`);
  const rest = workflow.slice(start + 1);
  const next = rest.search(/^  [a-z][a-z0-9-]*:\n/m);
  return next < 0 ? rest : rest.slice(0, next);
};
const linuxJob = job("linux");
const packageBuildDir = linuxJob.match(
  /package-linux\.sh[\s\S]*?--build-dir "([^"]+)"/);
assert.ok(packageBuildDir, "the linux job must build the .deb with --build-dir");
assert.match(linuxJob,
  new RegExp(`package-appimage\\.sh[\\s\\S]*?--build-dir "${packageBuildDir[1].replace(/[$.{}]/g, "\\$&")}"`),
  "the linux job must make the AppImage from the .deb's build tree");
assert.match(linuxJob,
  /dpkg-deb -x [^\n]*\.deb"? "\$deb_root"\n\s+cmp "\$deb_root\/usr\/bin\/leanmark" "\$appdir\/usr\/bin\/leanmark"/,
  "the linux job must check that the AppImage's binary is the .deb's");
assert.match(linuxJob,
  /path: \|\n\s+release\/\*\.deb\n\s+release\/\*\.deb\.sha256\n\s+release\/\*\.AppImage\n\s+release\/\*\.AppImage\.sha256\n/,
  "the linux job must upload the .deb and the AppImage, each with its .sha256");
const lifecycleJob = job("appimage-lifecycle");
assert.match(lifecycleJob, /needs: linux/, "appimage-lifecycle must test the linux job's AppImage");
for (const image of ["ubuntu:24.04", "fedora:45", "archlinux:"]) {
  assert.ok(lifecycleJob.includes(`image: ${image}`),
    `appimage-lifecycle must run in a clean ${image} container`);
}
assert.match(lifecycleJob, /tests\/linux\/Test-AppImageLifecycle\.sh/,
  "appimage-lifecycle must run tests/linux/Test-AppImageLifecycle.sh");
const releaseJob = job("release");
for (const asset of [
  "LeanMark-v${LEANMARK_VERSION}-linux-x86_64.AppImage",
  "LeanMark-v${LEANMARK_VERSION}-linux-x86_64.AppImage.sha256"
]) {
  assert.ok(releaseJob.includes(`"${asset}"`),
    `the release job must require the asset ${asset}`);
}
assert.match(releaseJob, /subject-path: \|[^\n]*\n(?:\s+release-assets\/\S+\n)*\s+release-assets\/\*\.AppImage\n/,
  "the release job must attest release-assets/*.AppImage");

console.log("LeanMark Linux source policy checks passed.");
