#!/usr/bin/env python3
"""Dependency-free static security and packaging checks for the macOS host."""

from __future__ import annotations

import plistlib
import json
import sys
from pathlib import Path


def require(condition: bool, message: str) -> None:
    if not condition:
        raise AssertionError(message)


def contains_all(text: str, needles: list[str], label: str) -> None:
    missing = [needle for needle in needles if needle not in text]
    require(not missing, f"{label} is missing: {', '.join(missing)}")


def main() -> int:
    if len(sys.argv) != 2:
        print("Usage: test_static.py <repository-root>", file=sys.stderr)
        return 2

    root = Path(sys.argv[1]).resolve()
    mac = root / "macos"
    required = [
        mac / "CMakeLists.txt",
        mac / "Info.plist.in",
        mac / "src" / "LMAppDelegate.mm",
        mac / "src" / "LMDocument.mm",
        mac / "src" / "LMDocumentWindowController.mm",
        mac / "src" / "LMResourceSchemeHandler.mm",
        mac / "scripts" / "package-macos.sh",
        root / "src" / "core" / "MarkdownCore.h",
        root / "src" / "core" / "MarkdownCore.cpp",
        root / "src" / "core" / "Places.h",
        root / "src" / "core" / "Places.cpp",
        root / "scripts" / "stage-runtime-assets.mjs",
    ]
    missing = [str(path.relative_to(root)) for path in required if not path.is_file()]
    require(not missing, f"required files are missing: {', '.join(missing)}")

    plist = plistlib.loads((mac / "Info.plist.in").read_bytes())
    manifest_version = json.loads((root / "package.json").read_text("utf-8"))["version"]
    require(plist["CFBundlePackageType"] == "APPL", "bundle must be an app")
    require(plist["LSMinimumSystemVersion"] == "@CMAKE_OSX_DEPLOYMENT_TARGET@",
            "deployment target must come from CMake")
    documents = plist["CFBundleDocumentTypes"]
    require(len(documents) == 1, "exactly one document type is expected")
    document = documents[0]
    require(document["CFBundleTypeRole"] == "Viewer",
            "Markdown registration must remain read-only")
    require(document["LSHandlerRank"] == "Alternate",
            "LeanMark must not force itself as the default handler")
    require(set(document["CFBundleTypeExtensions"]) ==
            {"md", "markdown", "mdown", "mkd"},
            "document extensions drifted from the core allowlist")
    require(document["NSDocumentClass"] == "LMDocument",
            "document type must resolve to LMDocument")

    scheme = (mac / "src" / "LMResourceSchemeHandler.mm").read_text("utf-8")
    contains_all(scheme, [
        "ApplicationResourceAllowlist",
        # The app scheme serves KaTeX and highlight.js from the shared core list.
        "leanmark::core::LazyAssetPaths()",
        "DocumentImageExtensions",
        "DecodedRelativePath",
        "URLByResolvingSymlinksInPath",
        "leanmark::core::IsPathWithin",
        "NSURLIsRegularFileKey",
        "kMaximumImageBytes",
    ], "custom scheme handler")
    require("allowingReadAccessToURL" not in scheme,
            "document folders must not be exposed through broad file URL access")

    window = (mac / "src" / "LMDocumentWindowController.mm").read_text("utf-8")
    contains_all(window, [
        "WKWebsiteDataStore.nonPersistentDataStore",
        "setURLSchemeHandler:_applicationSchemeHandler",
        "setURLSchemeHandler:_documentSchemeHandler",
        "message.frameInfo.isMainFrame",
        "IsExpectedAppURL(frameURL)",
        "window.LeanMarkHost.receive(payload)",
        # Code copy goes through the host, which caps the text it accepts.
        "@\"copyText\" : @YES",
        "[command hasPrefix:@\"copy-text|\"]",
        "kCopyTextMaxLength",
        "configureWebViewForDocument:document",
        "WKNavigationActionPolicyCancel",
        "WKNavigationResponsePolicyCancel",
        "WKPermissionDecisionDeny",
        "completionHandler(nil)",
    ], "WKWebView host")
    require("self.document = document;" not in window,
            "NSDocument must attach its window controller through addWindowController")
    # Saved and requested themes, the theme cycle, and the window appearance
    # follow the shared core, so dim and dusk work here as on Windows and Linux.
    require(window.count("leanmark::core::ParseTheme(") >= 2,
            "saved and requested themes must go through the shared parser")
    contains_all(window, [
        "leanmark::core::NextTheme(",
        "leanmark::core::IsDarkTheme(",
    ], "shared theme rules")
    require('isEqualToString:@"dark"' not in window,
            "theme names must not be compared by hand; unknown values fall back in the core")

    # Zoom is applied inside the page so the toolbar keeps its size: the web
    # view's own pageZoom stays at 1.0 and only the saved level travels.
    import re
    zoom_assignments = re.findall(r"pageZoom\s*=\s*([^;]+);", window)
    require(zoom_assignments and all(value.strip() == "1.0" for value in zoom_assignments),
            "the web view must stay at pageZoom 1.0; the reader zooms the document itself")
    # The text width is saved like the theme, read through the shared parser.
    contains_all(window, [
        'LMTextWidthPreferenceKey = @"LeanMarkTextWidth"',
        "leanmark::core::ParseTextWidth(",
        "leanmark::core::TextWidthName(",
        '[command hasPrefix:@"width|"]',
    ], "text width setting")
    require(window.count("LMTextWidthPreferenceKey") >= 3,
            "the text width must be both read and saved")
    # Files dropped on the window open as documents instead of reaching
    # WebKit, which would try to load them in place of the reader.
    contains_all(window, [
        "@interface LMReaderWebView : WKWebView",
        "NSPasteboardURLReadingFileURLsOnlyKey",
        "application:NSApp openURLs:URLs",
        "[[LMReaderWebView alloc] initWithFrame:",
    ], "file drop")
    # A drag that starts inside the page (a link to a local file) has a
    # dragging source and goes to WebKit, so a dropped link cannot open what
    # a click on it refuses. One drop opens at most 64 files, as on Windows.
    contains_all(window, [
        "_draggingFiles = sender.draggingSource == nil &&",
        "constexpr NSUInteger kMaximumForwardedPaths = 64;",
        "if (URLs.count > kMaximumForwardedPaths) {",
        "subarrayWithRange:NSMakeRange(0, kMaximumForwardedPaths)",
    ], "file drop limits")
    require(window.index("subarrayWithRange:NSMakeRange(0, kMaximumForwardedPaths)") <
            window.index("application:NSApp openURLs:URLs"),
            "dropped files must be cut to 64 before they are opened")

    document_source = (mac / "src" / "LMDocument.mm").read_text("utf-8")
    contains_all(document_source, [
        "leanmark::core::RenderMarkdownFile",
        "leanmark::core::IsSupportedMarkdownPath",
        'documentBaseUrl\" : @\"leanmark-doc://document/\"',
        "last complete view is still shown",
    ], "document host")

    cmake = (mac / "CMakeLists.txt").read_text("utf-8")
    root_cmake = (root / "CMakeLists.txt").read_text("utf-8")
    contains_all(cmake, [
        "LEANMARK_MANIFEST_VERSION",
        'set(LEANMARK_BUNDLE_IDENTIFIER "io.github.abooodbah.LeanMark"',
        'set(CMAKE_OSX_ARCHITECTURES "arm64;x86_64"',
        "scripts/stage-runtime-assets.mjs",
        "XCODE_ATTRIBUTE_MACOSX_DEPLOYMENT_TARGET",
        "XCODE_ATTRIBUTE_PRODUCT_BUNDLE_IDENTIFIER",
        "XCODE_ATTRIBUTE_CODE_SIGNING_ALLOWED \"NO\"",
        "LeanMarkMacWebKitSmoke",
        "package_macos",
        "if(TARGET leanmark_core)",
    ], "macOS CMake target")
    require(f"VERSION {manifest_version}" not in cmake,
            "macOS project version must be derived, not hardcoded")
    root_deployment = root_cmake.find('set(CMAKE_OSX_DEPLOYMENT_TARGET "12.0"')
    root_project = root_cmake.find("project(")
    require(root_deployment >= 0 and root_deployment < root_project,
            "root macOS deployment target must be set before project()")
    require("if(CMAKE_HOST_APPLE)" in root_cmake,
            "root pre-project deployment guard must use the host macOS flag")
    mac_deployment = cmake.find('set(CMAKE_OSX_DEPLOYMENT_TARGET "12.0"')
    mac_project = cmake.find("project(LeanMarkMac")
    require(mac_deployment >= 0 and mac_deployment < mac_project,
            "standalone macOS deployment target must be set before project()")
    contains_all(root_cmake, ["if(APPLE)", "add_subdirectory(macos)"],
                 "root macOS build integration")

    package = (mac / "scripts" / "package-macos.sh").read_text("utf-8")
    contains_all(package, [
        "codesign --force --sign - --options runtime --timestamp=none",
        '"status": "not-attempted"',
        '"developerID": false',
        '"trustedPublisher": false',
        '"publicDistributionReady": false',
        '"releaseChannel": "preview"',
        'package_name="LeanMark-v${version}-macos-universal-preview"',
        "lipo -archs",
        "shasum -a 256",
    ], "package trust metadata")
    require('package_name="LeanMark-v${version}-macos-universal"' not in package,
            "macOS preview package must not use the stable artifact name")
    require("notarytool" not in package and "stapler staple" not in package,
            "credential-free packaging must not imply notarization")

    reader_html = (root / "assets" / "reader.html").read_text("utf-8")
    reader_js = (root / "assets" / "reader.js").read_text("utf-8")
    require("leanmark-doc:" in reader_html,
            "reader CSP must explicitly permit the confined document scheme")
    contains_all(reader_js, [
        "window.webkit",
        "messageHandlers.leanmark",
        "window.LeanMarkHost",
        "documentBaseUrl",
    ], "shared WebKit reader bridge")

    # The optional update check (docs/update-check.md): the version line from
    # the bundle, an ephemeral session made only when a check runs, no
    # cookies, cache or redirects, an answer capped at 1 MiB, test mode kept
    # out of the user's defaults, and a late answer dropped.
    delegate = (mac / "src" / "LMAppDelegate.mm").read_text("utf-8")
    contains_all(delegate, [
        'infoDictionary[@"CFBundleShortVersionString"]',
        "leanmark::update::RulesForLaunch(_smokeTesting, _updateTestHook",
        "initWithSuiteName:_updateStoreName",
        "TestStoreKind::Name, UTF8(ownIdentifier)",
        "NSURLSessionConfiguration.ephemeralSessionConfiguration",
        "HTTPCookieAcceptPolicyNever",
        "configuration.HTTPCookieStorage = nil",
        "configuration.URLCache = nil",
        "request.HTTPShouldHandleCookies = NO",
        "@(leanmark::update::kUserAgent)",
        "leanmark::update::kMaximumResponseBytes",
        "NSURLSessionResponseCancel",
        "willPerformHTTPRedirection",
        "completionHandler(nil);",
        "leanmark::update::KeepsAnswer(_updateEnabled, generation, _updateGeneration)",
        "++_updateGeneration;",
        '[request setValue:@"en" forHTTPHeaderField:@"Accept-Language"]',
        "persistentDomainForName:_updateDomain",
        "[self readUpdateValues:NO];",
        "if (![self saveUpdateValue:@(static_cast<long long>(now)) forKey:LMUpdateCheckLastKey])",
        "leanmark::update::ShowsNotice(",
        "leanmark::update::ReleaseUrl(*found)",
        "!_updateRules.mayCheck",
        "_updateStarted = YES;\n    _requestGeneration = _updateGeneration;",
    ], "update check")
    require(delegate.find("_updateLastCheck = now;") < delegate.find("dataTaskWithRequest"),
            "the time of a check is saved before its request")
    check_guard = delegate[delegate.find("- (void)maybeCheckForUpdate {"):]
    require("!_firstPageShown" in check_guard[:check_guard.find("return;")],
            "no check starts before the first page is shown, even when the box is ticked earlier")
    choice = delegate[delegate.find("- (void)setUpdateCheckEnabled:(BOOL)enabled {"):]
    choice = choice[:choice.find("\n}\n")]
    require("if (![self saveUpdateValue:@(enabled) forKey:LMUpdateCheckKey]) {\n"
            "        [self readUpdateValues:NO];" in choice and
            choice.find("readUpdateValues:NO") < choice.find("sendUpdateCheckState"),
            "when the choice cannot be saved, the stored choice is read back and sent to the page")
    require("boolForKey:LMUpdateCheckKey" not in delegate and
            "objectForKey:LMUpdateCheckLastKey" not in delegate,
            "the update values are read from the persistent domain only, never launch arguments")
    check_start = delegate.find("- (void)maybeCheckForUpdate {")
    check_end = delegate.find("didReceiveResponse:", check_start)
    session_at = delegate.find("sessionWithConfiguration:")
    require(delegate.count("sessionWithConfiguration:") == 1 and
            check_start < session_at < check_end,
            "the session is made only in maybeCheckForUpdate, when a check runs")
    contains_all(window, [
        '[command isEqualToString:@"page-shown"]',
        '@"updateCheck" : @{@"available" : @YES',
        '@"version" : [Delegate() buildVersion]',
        '[command hasPrefix:@"open-release|"]',
        '[command hasPrefix:@"dismiss-update|"]',
    ], "update check messages")
    require("connect-src 'none'" in reader_html,
            "the reader page makes no request of its own")

    # The leanmark command for the Homebrew cask's binary stanza: it finds
    # its bundle through the cask's symlink and hands the files to that
    # LeanMark with open, which returns at once.
    command = mac / "leanmark"
    require(command.is_file(), "the bundle's leanmark command is missing")
    contains_all(command.read_text("utf-8"), [
        'while [ -L "$self" ]',
        'exec open -a "$app"',
    ], "leanmark command")
    cmake = (mac / "CMakeLists.txt").read_text("utf-8")
    require('"${CMAKE_CURRENT_LIST_DIR}/leanmark"' in cmake and
            "Resources/leanmark" in cmake,
            "the build must put the leanmark command in Contents/Resources")

    print("LeanMark macOS static checks: PASS")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except AssertionError as error:
        print(f"LeanMark macOS static checks: FAIL: {error}", file=sys.stderr)
        raise SystemExit(1)
